import { memoryEntries } from "./memory.policy.ts";
import { Context, Effect, Layer } from "effect";
import type {
  MemorySearchRequest,
  MemoryReport,
  ResearchMemoryEntry,
  PackageFreshness,
} from "@baymax/contracts/research-curation";
import { ResearchStore } from "../../ports/repository.ts";
import { ResearchInputs } from "../../ports/research-input.ts";
import { ResearchRetrieval } from "../../ports/research-retrieval.ts";
import { attempt, now } from "../../shared/operation.ts";
import { missing } from "../research/investigation-state.service.ts";

const makeMemory = Effect.gen(function* () {
  const repository = yield* ResearchStore,
    inputs = yield* ResearchInputs,
    retrieval = yield* ResearchRetrieval;
  const checkPackage = (userId: string, runId: string) =>
    Effect.gen(function* () {
      const value = yield* attempt("memory.package", () =>
        repository.knowledgePackage(userId, runId),
      );
      if (!value) return yield* Effect.fail(missing());
      const input = yield* inputs.read(userId);
      const at = yield* now;
      const reasons: string[] = [];
      if (value.quality === "blocked")
        reasons.push("Package has no eligible atoms");
      if (value.profileVersion !== input.context.profile.version)
        reasons.push("Learner profile has changed");
      const refs = value.sequence.flatMap((item) => item.passages);
      const versions = [
        ...new Map(
          refs.map((p) => [p.documentId + ":" + p.documentVersion, p]),
        ).values(),
      ];
      const documents = yield* Effect.forEach(
        versions,
        (p) =>
          retrieval.current(
            userId,
            input.context,
            p.documentId,
            p.documentVersion,
          ),
        { concurrency: 2 },
      );
      if (
        refs.some(
          (p) =>
            !documents.some(
              (doc) =>
                doc &&
                doc.id === p.documentId &&
                doc.version === p.documentVersion &&
                doc.scope === p.scope &&
                doc.content[p.field]?.slice(p.start, p.end) === p.text,
            ),
        )
      )
        reasons.push("Evidence scope or current source version has changed");
      if (
        memoryEntries(value, value.createdAt).some(
          (entry) => entry.reviewAfter <= at,
        )
      )
        reasons.push("Source review deadline passed");
      for (const id of value.researchRunIds) {
        const audits = yield* attempt("memory.verification", () =>
          Promise.all([
            repository.verificationReport(userId, id, "deterministic"),
            repository.verificationReport(userId, id, "semantic"),
          ]),
        );
        const selected = new Set(
          value.sequence
            .filter((item) => item.runId === id)
            .flatMap((item) => item.claims.map((c) => c.id)),
        );
        if (
          audits.some(
            (audit) =>
              audit &&
              (audit.status === "in-progress" ||
                audit.profileVersion !== input.context.profile.version ||
                audit.pairs.some(
                  (p) =>
                    selected.has(p.claimId) &&
                    (p.status === "needs-review" ||
                      p.relation === "contradicts"),
                )),
          )
        )
          reasons.push(
            "Advanced verification requires review of selected claims",
          );
      }
      const freshness: PackageFreshness = {
        packageId: value.id,
        version: value.version,
        status:
          value.quality === "blocked"
            ? "blocked"
            : reasons.length
              ? "needs_review"
              : "current",
        reasons,
        checkedAt: at,
      };
      yield* attempt("memory.package-freshness", () =>
        repository.savePackageFreshness(userId, freshness),
      );
      return freshness;
    });
  return {
    checkPackage,
    search: (userId: string, request: MemorySearchRequest) =>
      Effect.gen(function* () {
        const input = yield* inputs.read(userId),
          at = yield* now;
        const entries = yield* attempt("memory.search", () =>
          repository.memoryEntries(
            userId,
            request.query,
            request.limit,
            request.embedding,
          ),
        );
        const visible = yield* Effect.forEach(
          entries,
          (entry) =>
            Effect.gen(function* () {
              const latest = yield* retrieval.latestVersion(
                userId,
                entry.passage.documentId,
              );
              let status: ResearchMemoryEntry["status"] = entry.status;
              if (latest && latest.version !== entry.passage.documentVersion)
                status = "superseded";
              else if (!latest && entry.scope !== "public")
                status = "withdrawn";
              else if (entry.status === "active" && entry.reviewAfter <= at)
                status = "needs_review";
              const allowed = yield* retrieval.current(
                userId,
                input.context,
                entry.passage.documentId,
                entry.passage.documentVersion,
              );
              if (!allowed && status === "active") status = "needs_review";
              if (status !== entry.status)
                yield* attempt("memory.invalidate", () =>
                  repository.updateMemoryEntry(
                    { ...entry, status },
                    entry.status,
                  ),
                );
              if (
                request.embedding &&
                (!allowed ||
                  status !== "active" ||
                  allowed.scope !== entry.passage.scope ||
                  allowed.content[entry.passage.field]?.slice(
                    entry.passage.start,
                    entry.passage.end,
                  ) !== entry.passage.text)
              )
                return undefined;
              // Never return an inaccessible public record or stale public content. Own historical records retain audit.
              if (
                entry.scope === "public" &&
                (!allowed ||
                  allowed.content[entry.passage.field]?.slice(
                    entry.passage.start,
                    entry.passage.end,
                  ) !== entry.passage.text)
              )
                return undefined;
              if (entry.scope !== "public" && entry.scope !== "user:" + userId)
                return undefined;
              return { ...entry, status };
            }),
          { concurrency: 2 },
        );
        const records = visible.filter(
          (entry): entry is ResearchMemoryEntry => entry !== undefined,
        );
        const report: MemoryReport = {
          entries: records,
          privateCount: records.filter((e) => e.scope === "user:" + userId)
            .length,
          publicCount: records.filter((e) => e.scope === "public").length,
        };
        return report;
      }),
  };
});
export class ResearchMemory extends Context.Tag("@baymax/ResearchMemory")<
  ResearchMemory,
  Effect.Effect.Success<typeof makeMemory>
>() {
  static readonly layer = Layer.effect(this, makeMemory);
}
