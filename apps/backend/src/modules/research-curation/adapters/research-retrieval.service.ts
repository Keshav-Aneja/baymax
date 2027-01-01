import { Effect, Layer } from "effect";
import {
  Discovery,
  Sources,
} from "@baymax/knowledge-opportunity-engine/services";
import { ResearchRetrieval } from "@baymax/research-curation-engine/retrieval";
import { ResearchError } from "@baymax/research-curation-engine/errors";
import type { LearnerContext } from "@baymax/contracts/user-preference-engine";
import type { KnowledgeOpportunity } from "@baymax/contracts/knowledge-opportunities";
import type { RetrievedDocument } from "@baymax/contracts/research-curation";

export const researchRetrievalLayer = Layer.effect(
  ResearchRetrieval,
  Effect.gen(function* () {
    const discovery = yield* Discovery;
    const sources = yield* Sources;
    return {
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
      retrieve: (
        userId: string,
        context: LearnerContext,
        opportunity: KnowledgeOpportunity,
        query: string,
        limit: number,
        excludeDocumentIds?: readonly string[],
      ) =>
        Effect.gen(function* () {
          const matches = yield* discovery.searchAllowed(userId, context, {
            query,
            limit: Math.min(100, limit + (excludeDocumentIds?.length ?? 0)),
          });
          const docs: RetrievedDocument[] = matches
            .filter(
              (hit) =>
                hit.sourceIds.length > 0 &&
                !excludeDocumentIds?.includes(hit.document.id),
            )
            .map((hit) => ({
              document: hit.document,
              sourceIds: hit.sourceIds,
              score: hit.score,
            }));
          // Seed exact candidate versions if there is unused capacity. The current qualified
          // Layer 2 opportunity already guarantees exclusion and provenance checks.
          for (const ref of excludeDocumentIds ? [] : opportunity.candidates) {
            if (docs.length >= limit) break;
            if (docs.some((item) => item.document.id === ref.documentId))
              continue;
            const versions = yield* sources.versions(userId, ref.documentId);
            const latest = versions.at(-1);
            if (latest?.version === ref.documentVersion)
              docs.push({
                document: latest,
                sourceIds: ref.sourceIds,
                score: ref.score,
              });
          }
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
