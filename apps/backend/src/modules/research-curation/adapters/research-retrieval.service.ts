import { ResearchAdvisor } from "@baymax/research-curation-engine/research-advisor";
import { Profiles } from "@baymax/user-preference-engine/services";
import {
  DecisionDiagnostics,
  type CandidateDecision,
  type DecisionObserver,
} from "@baymax/knowledge-opportunity-engine/decision-observer";
import {
  learningFeatures,
  type LearningTreatment,
} from "@baymax/contracts/learning-engine/treatment";
import { evidencePool } from "./evidence-pool.service.ts";
import { ResearchStore } from "@baymax/research-curation-engine/ports";
import { ResearchLearningTreatment } from "@baymax/research-curation-engine/learning-treatment";
import { Effect, Layer, Clock, Option } from "effect";
import {
  Discovery,
  Sources,
} from "@baymax/knowledge-opportunity-engine/services";
import {
  ResearchRetrieval,
  type GroupSearchContext,
} from "@baymax/research-curation-engine/retrieval";
import { ResearchError } from "@baymax/research-curation-engine/errors";
import type { LearnerContext } from "@baymax/contracts/user-preference-engine";
import type { KnowledgeOpportunity } from "@baymax/contracts/knowledge-opportunities";
import type { RetrievedDocument } from "@baymax/contracts/research-curation";

export const researchRetrievalLayer = Layer.effect(
  ResearchRetrieval,
  Effect.gen(function* () {
    const observe = Option.getOrUndefined(
      yield* Effect.serviceOption(DecisionDiagnostics),
    );
    const treatment = Option.getOrElse(
      yield* Effect.serviceOption(ResearchLearningTreatment),
      () => "legacy" as const,
    );
    const features = learningFeatures(treatment);
    const discovery = yield* Discovery;
    const advisor = Option.getOrUndefined(
      yield* Effect.serviceOption(ResearchAdvisor),
    );
    const profiles = Option.getOrUndefined(
      yield* Effect.serviceOption(Profiles),
    );
    const sources = yield* Sources;
    const memory = yield* ResearchStore;
    return {
      latestVersion: (userId: string, id: string) =>
        sources.versions(userId, id).pipe(
          Effect.map((versions) => versions.at(-1)),
          Effect.mapError(
            (cause) =>
              new ResearchError({
                kind: "StorageFailure",
                message: "Could not read latest document version",
                cause,
              }),
          ),
        ),
      current: (
        userId: string,
        context: LearnerContext,
        id: string,
        version: number,
      ) =>
        discovery.allowedVersion(userId, context, id, version).pipe(
          Effect.mapError(
            (cause) =>
              new ResearchError({
                kind: "StorageFailure",
                message: "Could not validate source version",
                cause,
              }),
          ),
        ),
      currentKnown: (
        userId: string,
        context: LearnerContext,
        id: string,
        version: number,
      ) =>
        discovery.knownDocument(userId, context, id, version).pipe(
          Effect.map((known) => (known ? { ...known, score: 0.5 } : undefined)),
          Effect.mapError(
            (cause) =>
              new ResearchError({
                kind: "StorageFailure",
                message: "Could not validate current authorized extraction",
                cause,
              }),
          ),
        ),
      retrieve: (
        userId: string,
        context: LearnerContext,
        opportunity: KnowledgeOpportunity,
        query: string,
        limit: number,
        excludeDocumentIds?: readonly string[],
        options?: {
          returnPool?: boolean;
          groupContext?: GroupSearchContext;
          localOnly?: boolean;
        },
      ) =>
        Effect.gen(function* () {
          const matches = features.researchEvidence
            ? []
            : yield* discovery.searchAllowed(userId, context, {
                query,
                limit: Math.min(100, limit + (excludeDocumentIds?.length ?? 0)),
              });
          const at = yield* Effect.map(Clock.currentTimeMillis, (ms) =>
            new Date(ms).toISOString(),
          );
          const entries = yield* Effect.tryPromise({
            try: () => memory.memoryEntries(userId, query, 20),
            catch: (cause) =>
              new ResearchError({
                kind: "StorageFailure",
                message: "Could not read research memory",
                cause,
              }),
          });
          const reused: RetrievedDocument[] = [];
          // One verified remembered source can seed retrieval without replacing novel material.
          for (const entry of entries) {
            if (
              reused.length >= Math.min(1, limit) ||
              entry.status !== "active" ||
              entry.reviewAfter <= at ||
              excludeDocumentIds?.includes(entry.passage.documentId)
            )
              continue;
            const known = yield* discovery.knownDocument(
              userId,
              context,
              entry.passage.documentId,
              entry.passage.documentVersion,
            );
            if (
              !known ||
              known.document.scope !== entry.passage.scope ||
              known.document.content[entry.passage.field]?.slice(
                entry.passage.start,
                entry.passage.end,
              ) !== entry.passage.text
            )
              continue;
            reused.push({ ...known, score: 0.5, reusedMemoryId: entry.id });
          }
          if (features.researchEvidence)
            return yield* evidencePool(
              discovery,
              userId,
              context,
              opportunity,
              query,
              limit,
              excludeDocumentIds ?? [],
              reused,
              features.stableSelection,
              options?.returnPool === true,
              observe,
              options?.groupContext,
              features.answerability,
              features.diversity,
              options?.localOnly ? undefined : advisor,
              (docs) =>
                Effect.gen(function* () {
                  if (!profiles) return false;
                  const current = yield* profiles
                    .context(userId)
                    .pipe(Effect.orDie);
                  if (current.profile.version !== context.profile.version)
                    return false;
                  const versions = yield* Effect.forEach(
                    docs,
                    (d) =>
                      discovery
                        .allowedVersion(
                          userId,
                          current,
                          d.document.id,
                          d.document.version,
                        )
                        .pipe(Effect.orDie),
                    { concurrency: 2 },
                  );
                  return versions.every(Boolean);
                }),
            );
          const decisions: CandidateDecision[] = [];
          const record = (
            item: RetrievedDocument,
            origin: "memory" | "search" | "seed",
            inputRank: number,
            reason: CandidateDecision["reason"],
            outputRank: number | null,
          ) => {
            if (observe)
              decisions.push({
                documentId: item.document.id,
                version: item.document.version,
                inputRank,
                outputRank,
                reason,
                discoveryOnly: item.document.content.discoveryOnly === true,
                hasDescription: Boolean(item.document.content.description),
                score: item.score,
                origin,
              });
          };
          const docs: RetrievedDocument[] = [...reused];
          if (observe)
            for (const [index, item] of reused.entries())
              record(item, "memory", index + 1, "selected", index + 1);
          for (const [index, hit] of matches.entries()) {
            const item = {
              document: hit.document,
              sourceIds: hit.sourceIds,
              score: hit.score,
            };
            const reason = !hit.sourceIds.length
              ? "missing-provenance"
              : excludeDocumentIds?.includes(hit.document.id)
                ? "previously-retrieved"
                : reused.some(
                      (candidate) => candidate.document.id === hit.document.id,
                    )
                  ? "already-present"
                  : "selected";
            if (reason !== "selected") {
              record(item, "search", index + 1, reason, null);
              continue;
            }
            docs.push(item);
            record(
              item,
              "search",
              index + 1,
              docs.length <= limit ? "selected" : "rank-cutoff",
              docs.length <= limit ? docs.length : null,
            );
          }
          // Seed exact candidate versions if there is unused capacity. The current qualified
          // Layer 2 opportunity already guarantees exclusion and provenance checks.
          const seeds = excludeDocumentIds ? [] : opportunity.candidates;
          const recordUnknownSeed = (
            index: number,
            reason: CandidateDecision["reason"],
          ) => {
            if (!observe) return;
            const ref = seeds[index];
            if (!ref) return;
            decisions.push({
              documentId: ref.documentId,
              version: ref.documentVersion,
              inputRank: index + 1,
              outputRank: null,
              reason,
              discoveryOnly: null,
              hasDescription: null,
              score: ref.score,
              origin: "seed",
            });
          };
          for (const [index, ref] of seeds.entries()) {
            if (docs.length >= limit) {
              if (observe)
                for (let tail = index; tail < seeds.length; tail++)
                  recordUnknownSeed(tail, "not-examined-capacity");
              break;
            }
            if (docs.some((item) => item.document.id === ref.documentId)) {
              recordUnknownSeed(index, "already-present");
              continue;
            }
            // Revalidate a previously qualified seed; a publication warning may have arrived since qualification.
            const known = yield* discovery.knownDocument(
              userId,
              context,
              ref.documentId,
              ref.documentVersion,
            );
            if (known) {
              const item = {
                document: known.document,
                sourceIds: known.sourceIds,
                score: ref.score,
              };
              docs.push(item);
              record(item, "seed", index + 1, "selected", docs.length);
            } else {
              recordUnknownSeed(index, "version-unavailable");
            }
          }
          observe?.({
            stage: "research-retrieval",
            limit,
            entries: decisions,
          });
          return docs.slice(0, limit);
        }).pipe(
          Effect.mapError(
            (cause) =>
              new ResearchError({
                kind: "StorageFailure",
                message: "Research retrieval failed",
                cause,
              }),
          ),
        ),
    };
  }),
);

export function makeResearchRetrievalLayer(
  observe?: DecisionObserver,
  treatment: LearningTreatment = "legacy",
) {
  const layer = researchRetrievalLayer.pipe(
    Layer.provide(Layer.succeed(ResearchLearningTreatment, treatment)),
  );
  return observe
    ? layer.pipe(Layer.provide(Layer.succeed(DecisionDiagnostics, observe)))
    : layer;
}
