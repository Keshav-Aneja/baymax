import { Context, Effect, Layer } from "effect";
import type {
  PairVerification,
  VerificationRequest,
  VerificationReport,
  PairDecision,
} from "@baymax/contracts/research-curation";
import { SemanticDecisions } from "@baymax/contracts/research-curation";
import type { Document } from "@baymax/contracts/knowledge-opportunities";
import { ResearchStore } from "../../ports/repository.ts";
import { ResearchInputs } from "../../ports/research-input.ts";
import { ResearchRetrieval } from "../../ports/research-retrieval.ts";
import {
  VerificationModel,
  verificationIdentity,
} from "../../ports/verification.ts";
import { attempt, now } from "../../shared/operation.ts";
import { missing, conflict } from "../research/investigation-state.service.ts";
import { ResearchError } from "../../shared/errors.ts";
import {
  selectPairs,
  currentPair,
  fingerprint,
  lineageGroups,
  literalRelation,
  makePairVerification,
} from "./verification.policy.ts";
const refKey = (id: string, version: number) => id + ":" + version;
function reportMetrics(
  pairs: readonly PairVerification[],
  cached: number,
  chargedTokens: number,
  chargedCostMicros: number,
  modelCalls: number,
): VerificationReport["metrics"] {
  return {
    pairs: pairs.length,
    assessed: pairs.filter((p) => p.method !== "unassessed").length,
    cached,
    stale: pairs.filter((p) => p.status === "needs-review").length,
    supported: pairs.filter((p) => p.relation === "supports").length,
    contradicted: pairs.filter((p) => p.relation === "contradicts").length,
    qualified: pairs.filter((p) => p.relation === "qualifies").length,
    uncertain: pairs.filter((p) => p.relation === "uncertain").length,
    chargedTokens,
    chargedCostMicros,
    modelCalls,
  };
}
const makeVerification = Effect.gen(function* () {
  const store = yield* ResearchStore,
    inputs = yield* ResearchInputs,
    retrieval = yield* ResearchRetrieval,
    model = yield* VerificationModel;
  const verify = (owner: string, runId: string, request: VerificationRequest) =>
    Effect.gen(function* () {
      if (request.mode === "semantic" && !request.consent)
        return yield* Effect.fail(
          new ResearchError({
            kind: "InvalidInput",
            message: "Explicit semantic verification consent required",
          }),
        );
      const bundle = yield* attempt("verification.bundle", () =>
        store.evidenceBundle(owner, runId),
      );
      if (!bundle) return yield* Effect.fail(missing());
      const context = (yield* inputs.read(owner)).context,
        at = yield* now;
      const previous = yield* attempt("verification.previous", () =>
        store.verificationReport(owner, runId, request.mode),
      );
      const identity = verificationIdentity(request.mode, model.identity);
      const pairs = selectPairs(bundle, request.maxPairs);
      const refs = [
        ...new Map(
          pairs.map((p) => [
            refKey(p.passage.documentId, p.passage.documentVersion),
            p.passage,
          ]),
        ).values(),
      ];
      const docs = new Map<string, Document>();
      yield* Effect.forEach(
        refs,
        (p) =>
          Effect.gen(function* () {
            const doc = yield* retrieval.current(
              owner,
              context,
              p.documentId,
              p.documentVersion,
            );
            if (doc) docs.set(refKey(p.documentId, p.documentVersion), doc);
          }),
        { concurrency: 2, discard: true },
      );
      const available = pairs.flatMap((pair) => {
        const document = docs.get(
          refKey(pair.passage.documentId, pair.passage.documentVersion),
        );
        return document && currentPair(pair, document)
          ? [{ pair, document }]
          : [];
      });
      const lineage = lineageGroups(available);
      const keys = available.map(({ pair, document }) =>
        fingerprint(pair, document, identity),
      );
      const cache = new Map(
        (yield* attempt("verification.cache", () =>
          store.verificationPairs(owner, keys),
        )).map((p) => [p.fingerprint, p]),
      );
      const pending = available.filter(
        ({ pair, document }) =>
          !cache.has(fingerprint(pair, document, identity)) &&
          literalRelation(pair) === "uncertain",
      );
      // Private acquired text may be authorized for local use only. Never send it to a hosted model.
      const publicBundle = bundle.passages.every((p) => p.scope === "public");
      const modelPairs =
        request.mode === "semantic" && publicBundle
          ? pending
              .filter(
                ({ document }) =>
                  document.scope === "public" &&
                  document.content.access === "public",
              )
              .map(({ pair }) => ({
                pairId: pair.id,
                statement: pair.claim.statement,
                text: pair.passage.text,
              }))
          : [];
      let chargedTokens = previous?.metrics.chargedTokens ?? 0,
        chargedCostMicros = previous?.metrics.chargedCostMicros ?? 0,
        modelCalls = previous?.metrics.modelCalls ?? 0;
      const decisions = new Map<string, PairDecision>();
      const limitations = [
        "Source attribution and reported methodology are not proof of factual truth",
        "Lineage groups are conservative metadata/text matches, not independently proven studies",
      ];
      if (pairs.length === request.maxPairs)
        limitations.push(
          "Pair budget reached; omitted claims remain unassessed",
        );
      if (request.mode === "semantic" && pending.length > modelPairs.length)
        limitations.push(
          "Private or mixed-scope source text and derived claims are not sent to a hosted model",
        );
      if (
        request.mode === "semantic" &&
        modelPairs.length &&
        (!previous || previous.metrics.modelCalls === 0)
      ) {
        const reservation = model.reserve(modelPairs, {
          maxDocuments: 0,
          maxIterations: 0,
          maxTokens: request.maxTokens,
          maxCostMicros: request.maxCostMicros,
        });
        if (
          reservation &&
          Number.isInteger(reservation.maxTokens) &&
          reservation.maxTokens > 0 &&
          reservation.maxTokens <= request.maxTokens &&
          Number.isInteger(reservation.maxCostMicros) &&
          reservation.maxCostMicros >= 0 &&
          reservation.maxCostMicros <= request.maxCostMicros &&
          reservation.maxOutputTokens > 0 &&
          reservation.maxOutputTokens <= reservation.maxTokens
        ) {
          const initial: VerificationReport = {
            userId: owner,
            runId,
            bundleVersion: bundle.version,
            profileVersion: context.profile.version,
            mode: request.mode,
            status: "in-progress",
            checkedAt: at,
            pairs: [],
            metrics: reportMetrics(
              [],
              0,
              reservation.maxTokens,
              reservation.maxCostMicros,
              1,
            ),
            limitations,
          };
          const claimed = yield* attempt("verification.claim", () =>
            store.transaction((tx) => tx.claimVerification(initial)),
          );
          if (!claimed)
            return yield* Effect.fail(
              conflict(
                "Verification already claimed; retry read after it completes",
              ),
            );
          chargedTokens = reservation.maxTokens;
          chargedCostMicros = reservation.maxCostMicros;
          modelCalls = 1;
          const result = yield* Effect.either(
            model.assess(modelPairs, reservation),
          );
          if (result._tag === "Right") {
            const validated = SemanticDecisions.safeParse(result.right);
            if (
              validated.success &&
              new Set(validated.data.decisions.map((d) => d.pairId)).size ===
                validated.data.decisions.length &&
              validated.data.decisions.every((d) =>
                modelPairs.some((p) => p.pairId === d.pairId),
              )
            ) {
              for (const d of validated.data.decisions)
                decisions.set(d.pairId, d);
            } else
              limitations.push("Malformed semantic response was discarded");
          } else
            limitations.push(
              "Model assessment unavailable; reservation not replayed",
            );
        } else
          limitations.push("Configured model or approved budget unavailable");
      } else if (previous?.status === "in-progress") {
        // An interrupted or concurrently executing reservation may have dispatched. Do not replay it.
        if (Date.parse(at) - Date.parse(previous.checkedAt) < 120_000)
          return yield* Effect.fail(
            conflict("Verification reservation is in progress"),
          );
        limitations.push(
          "Previous model reservation unconfirmed; never automatically replayed",
        );
      }
      if (
        previous &&
        previous.metrics.modelCalls > 0 &&
        modelPairs.length &&
        previous.status !== "in-progress"
      )
        limitations.push(
          "An existing semantic assessment is never automatically replayed; new pairs remain unassessed",
        );
      const after = (yield* inputs.read(owner)).context;
      if (after.profile.version !== context.profile.version)
        return yield* Effect.fail(
          conflict("Learner profile changed during verification"),
        );
      // Recheck the bound documents after a model call, never commit a stale decision.
      if (decisions.size) {
        yield* Effect.forEach(
          refs,
          (p) =>
            Effect.gen(function* () {
              const doc = yield* retrieval.current(
                owner,
                after,
                p.documentId,
                p.documentVersion,
              );
              if (!doc) docs.delete(refKey(p.documentId, p.documentVersion));
              else docs.set(refKey(p.documentId, p.documentVersion), doc);
            }),
          { concurrency: 2, discard: true },
        );
      }
      let cached = 0;
      const assessments: PairVerification[] = [];
      for (const pair of pairs) {
        const document = docs.get(
          refKey(pair.passage.documentId, pair.passage.documentVersion),
        );
        const group = lineage.get(pair.id) ?? pair.passage.independenceGroupId;
        const key =
          document && currentPair(pair, document)
            ? fingerprint(pair, document, identity)
            : undefined;
        const existing = key ? cache.get(key) : undefined;
        if (existing) {
          cached++;
          assessments.push({
            ...existing,
            pairId: pair.id,
            claimId: pair.claim.id,
            passageId: pair.passage.id,
            lineage: group,
          });
        } else
          assessments.push(
            makePairVerification(
              pair,
              document,
              identity,
              group,
              decisions.get(pair.id),
            ),
          );
      }
      const metrics = reportMetrics(
        assessments,
        cached,
        chargedTokens,
        chargedCostMicros,
        modelCalls,
      );
      const report: VerificationReport = {
        userId: owner,
        runId,
        bundleVersion: bundle.version,
        profileVersion: context.profile.version,
        mode: request.mode,
        status: metrics.stale
          ? "needs-review"
          : !pairs.length ||
              metrics.uncertain ||
              pairs.length === request.maxPairs
            ? "partial"
            : "complete",
        checkedAt: at,
        pairs: assessments,
        metrics,
        limitations,
      };
      yield* attempt("verification.save", () =>
        store.transaction(async (tx) => {
          await tx.saveVerificationPairs(
            owner,
            assessments.filter(
              (p) => p.status === "current" && p.method !== "unassessed",
            ),
          );
          await tx.saveVerification(report);
        }),
      );
      return report;
    });
  return {
    verify,
    inspect: (
      owner: string,
      runId: string,
      mode?: VerificationRequest["mode"],
    ) =>
      attempt("verification.inspect", async () => {
        if (!(await store.findRun(owner, runId))) throw missing();
        return (await store.verificationReport(owner, runId, mode)) ?? null;
      }),
  };
});
export class AdvancedVerification extends Context.Tag(
  "@baymax/AdvancedVerification",
)<AdvancedVerification, Effect.Effect.Success<typeof makeVerification>>() {
  static readonly layer = Layer.effect(this, makeVerification);
}
