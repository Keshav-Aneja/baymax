import { Context, Effect, Layer } from "effect";
import type {
  DiscoveryMatch,
  DiscoveryQuery,
} from "@baymax/contracts/knowledge-opportunities";
import { KnowledgeStore } from "../../ports/repository.ts";
import { attempt } from "../../shared/operation.ts";
import {
  ftsExpression,
  matchScore,
  similarTitles,
} from "./discovery.policy.ts";

const makeDiscovery = Effect.gen(function* () {
  const store = yield* KnowledgeStore;
  return {
    search: (userId: string, input: DiscoveryQuery) =>
      attempt("discovery.search", () => {
        const fullText = store.fullText(
          userId,
          ftsExpression(input.query),
          Math.min(500, input.limit * 10),
        );
        const hits = new Set(fullText.map((doc) => doc.id));
        // Bounded local fuzzy fallback, not a claim of semantic embeddings.
        const pool = [
          ...new Map(
            [...fullText, ...store.documents(userId, 500)].map((doc) => [
              doc.id,
              doc,
            ]),
          ).values(),
        ];
        const ranked = pool
          .map((document) => ({
            document,
            score: matchScore(input.query, document, hits.has(document.id)),
          }))
          .filter((hit) => hit.score >= 0.08)
          .sort(
            (a, b) =>
              b.score - a.score || a.document.id.localeCompare(b.document.id),
          )
          .slice(0, input.limit);
        return ranked.map(({ document, score }): DiscoveryMatch => ({
          document,
          score,
          methods: hits.has(document.id)
            ? ["full-text", "lexical-similarity"]
            : ["lexical-similarity"],
          sourceIds: store.provenance(userId, document.id),
          relatedDocumentIds: store.relatedDocuments(userId, document),
          overlappingDocumentIds: pool
            .filter((other) => similarTitles(document, other))
            .map((other) => other.id)
            .slice(0, 20),
        }));
      }),
  };
});
export class Discovery extends Context.Tag("@baymax/Discovery")<
  Discovery,
  Effect.Effect.Success<typeof makeDiscovery>
>() {
  static readonly layer = Layer.effect(this, makeDiscovery);
}
