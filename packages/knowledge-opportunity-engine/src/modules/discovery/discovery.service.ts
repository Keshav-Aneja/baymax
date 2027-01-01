import { documentAllowed } from "../../shared/eligibility.policy.ts";
import type { LearnerContext } from "@baymax/contracts/user-preference-engine";
import { Context, Effect, Layer } from "effect";
import type {
  DiscoveryMatch,
  DiscoveryQuery,
} from "@baymax/contracts/knowledge-opportunities";
import type { Document } from "@baymax/contracts/knowledge-opportunities";
import { KnowledgeStore } from "../../ports/repository.ts";
import { attempt } from "../../shared/operation.ts";
import {
  ftsExpression,
  matchScore,
  similarTitles,
} from "./discovery.policy.ts";

const makeDiscovery = Effect.gen(function* () {
  const store = yield* KnowledgeStore;
  const search = (userId: string, input: DiscoveryQuery) =>
    attempt("discovery.search", async () => {
      const fullText = await store.fullText(
        userId,
        ftsExpression(input.query),
        Math.min(500, input.limit * 10),
      );
      const hits = new Set(fullText.map((doc) => doc.id));
      const semantic = input.embedding
        ? await store.semanticSearch(
            userId,
            input.embedding,
            Math.min(100, input.limit * 5),
          )
        : [];
      const key = (doc: Document) => doc.id + ":" + doc.version;
      const vectorScores = new Map(
        semantic.map((hit) => [
          key(hit.document),
          Math.max(0, 1 - hit.distance),
        ]),
      );
      // Bounded local fuzzy fallback, not a claim of semantic embeddings.
      const pool = [
        ...new Map(
          [
            ...fullText,
            ...semantic.map((hit) => hit.document),
            ...(await store.documents(userId, 500)),
          ].map((doc) => [doc.id, doc]),
        ).values(),
      ];
      const ranked = pool
        .map((document) => ({
          document,
          score: Math.max(
            matchScore(input.query, document, hits.has(document.id)),
            0.8 * (vectorScores.get(key(document)) ?? 0),
          ),
        }))
        .filter((hit) => hit.score >= 0.08)
        .sort(
          (a, b) =>
            b.score - a.score || a.document.id.localeCompare(b.document.id),
        )
        .slice(0, input.limit);
      const result: DiscoveryMatch[] = [];
      for (const { document, score } of ranked)
        result.push({
          document,
          score,
          methods: [
            ...(hits.has(document.id) ? ["full-text" as const] : []),
            "lexical-similarity",
            ...(vectorScores.has(key(document))
              ? ["semantic-vector" as const]
              : []),
          ],
          sourceIds: await store.provenance(userId, document.id),
          relatedDocumentIds: await store.relatedDocuments(userId, document),
          overlappingDocumentIds: pool
            .filter((other) => similarTitles(document, other))
            .map((other) => other.id)
            .slice(0, 20),
        });
      return result;
    });
  return {
    search,
    allowedVersion: (
      userId: string,
      context: LearnerContext,
      documentId: string,
      documentVersion: number,
    ) =>
      attempt("discovery.allowed-version", async () => {
        const latest = (await store.documentVersions(userId, documentId)).at(
          -1,
        );
        if (
          !latest ||
          latest.version !== documentVersion ||
          !documentAllowed(
            context,
            latest,
            await store.sourceNames(userId, documentId),
          )
        )
          return undefined;
        return latest;
      }),
    knownDocument: (
      userId: string,
      context: LearnerContext,
      documentId: string,
      documentVersion: number,
    ) =>
      attempt("discovery.known-document", async () => {
        const document = (await store.documentVersions(userId, documentId)).at(
          -1,
        );
        if (
          !document ||
          document.version !== documentVersion ||
          !documentAllowed(
            context,
            document,
            await store.sourceNames(userId, documentId),
          )
        )
          return undefined;
        const sourceIds = await store.provenance(userId, documentId);
        return sourceIds.length ? { document, sourceIds } : undefined;
      }),
    searchAllowed: (
      userId: string,
      context: LearnerContext,
      input: DiscoveryQuery,
    ) =>
      search(userId, { ...input, limit: Math.min(100, input.limit * 5) }).pipe(
        Effect.flatMap((matches) =>
          attempt("discovery.research-scope", async () => {
            const allowed: DiscoveryMatch[] = [];
            for (const hit of matches) {
              if (
                documentAllowed(
                  context,
                  hit.document,
                  await store.sourceNames(userId, hit.document.id),
                )
              )
                allowed.push(hit);
              if (allowed.length >= input.limit) break;
            }
            return allowed;
          }),
        ),
      ),
  };
});
export class Discovery extends Context.Tag("@baymax/Discovery")<
  Discovery,
  Effect.Effect.Success<typeof makeDiscovery>
>() {
  static readonly layer = Layer.effect(this, makeDiscovery);
}
