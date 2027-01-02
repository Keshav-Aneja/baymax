import {
  normalizeDoi,
  OpenAlexId,
} from "@baymax/contracts/knowledge-opportunities";
import { classifyEvidence } from "./evidence-eligibility.policy.ts";
import { documentAllowed } from "../../shared/eligibility.policy.ts";
import type { LearnerContext } from "@baymax/contracts/user-preference-engine";
import { Context, Effect, Layer, Option } from "effect";
import type {
  DiscoveryMatch,
  DiscoveryQuery,
} from "@baymax/contracts/knowledge-opportunities";
import type { Document } from "@baymax/contracts/knowledge-opportunities";
import {
  DecisionDiagnostics,
  type CandidateDecision,
  type DecisionObserver,
} from "../../ports/decision-observer.ts";
import { KnowledgeStore } from "../../ports/repository.ts";
import { attempt } from "../../shared/operation.ts";
import {
  ftsExpression,
  matchComponents,
  similarTitles,
  stableDocumentCompare,
} from "./discovery.policy.ts";

const makeDiscovery = Effect.gen(function* () {
  const observe = Option.getOrUndefined(
    yield* Effect.serviceOption(DecisionDiagnostics),
  );
  const store = yield* KnowledgeStore;
  async function notQuarantined(document: Document) {
    const doi = normalizeDoi(
      document.content.doi ?? document.content.canonicalUrl,
    );
    const oa = OpenAlexId.safeParse(
      document.content.externalId ?? document.content.canonicalUrl,
    );
    if (!doi && !oa.success) return true;
    return (
      (
        await store.publicationWarnings({
          doi,
          openAlexId: oa.success ? oa.data : undefined,
        })
      ).length === 0
    );
  }
  const search = (
    userId: string,
    input: DiscoveryQuery,
    evidenceContext?: LearnerContext,
    stable = false,
  ) =>
    attempt("discovery.search", async () => {
      const fullText = await store.fullText(
        userId,
        ftsExpression(input.query),
        Math.min(500, input.limit * 10),
        Boolean(evidenceContext),
      );
      const hits = new Set(fullText.map((doc) => doc.id));
      const semantic = input.embedding
        ? await store.semanticSearch(
            userId,
            input.embedding,
            Math.min(100, input.limit * 5),
            Boolean(evidenceContext),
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
            ...(await store.documents(userId, 500, Boolean(evidenceContext))),
          ].map((doc) => [doc.id, doc]),
        ).values(),
      ];
      const scored = pool.map((document) => {
        const lexical = matchComponents(
          input.query,
          document,
          hits.has(document.id),
        );
        const vectorScore = 0.8 * (vectorScores.get(key(document)) ?? 0);
        return {
          document,
          lexical,
          vectorScore,
          score: Math.max(lexical.score, vectorScore),
        };
      });
      const eligible = scored
        .filter((hit) => hit.score >= 0.08)
        .sort(
          (a, b) =>
            b.score - a.score ||
            (stable
              ? stableDocumentCompare(a.document, b.document)
              : a.document.id.localeCompare(b.document.id)),
        );
      const admittedSources = new Map<string, string[]>();
      const denied = new Map<string, CandidateDecision["reason"]>();
      const ranked = [];
      if (evidenceContext) {
        for (const hit of eligible) {
          if (ranked.length >= input.limit) break;
          const latest = (
            await store.documentVersions(userId, hit.document.id)
          ).at(-1);
          if (!latest || latest.version !== hit.document.version) {
            denied.set(key(hit.document), "version-unavailable");
            continue;
          }
          if (!(await notQuarantined(latest))) {
            denied.set(key(hit.document), "evidence-ineligible");
            continue;
          }
          if (
            !documentAllowed(
              evidenceContext,
              latest,
              await store.sourceNames(userId, latest.id),
            )
          ) {
            denied.set(key(hit.document), "scope-excluded");
            continue;
          }
          const sourceIds = await store.provenance(userId, latest.id);
          if (classifyEvidence(latest, sourceIds, true).kind !== "candidate") {
            denied.set(key(hit.document), "evidence-ineligible");
            continue;
          }
          admittedSources.set(key(latest), sourceIds);
          ranked.push(hit);
        }
      } else ranked.push(...eligible.slice(0, input.limit));
      const outputRanks = new Map(
        ranked.map((hit, index) => [key(hit.document), index + 1]),
      );
      if (observe) {
        const ranks = new Map(
          eligible.map((hit, index) => [key(hit.document), index + 1]),
        );
        observe({
          stage: "discovery-rank",
          limit: input.limit,
          entries: scored.map(({ document, lexical, vectorScore, score }) => {
            const rank = ranks.get(key(document)) ?? null;
            return {
              documentId: document.id,
              version: document.version,
              inputRank: rank,
              outputRank: outputRanks.get(key(document)) ?? null,
              reason:
                rank === null
                  ? "below-threshold"
                  : outputRanks.has(key(document))
                    ? "selected"
                    : (denied.get(key(document)) ?? "rank-cutoff"),
              discoveryOnly: document.content.discoveryOnly === true,
              hasDescription: Boolean(document.content.description),
              lexical,
              vectorScore,
              score,
            };
          }),
        });
      }
      const result: DiscoveryMatch[] = [];
      const sourceOrigins = await store.emergingOrigins(
        userId,
        ranked.map((hit) => hit.document.content.canonicalUrl),
      );
      for (const { document, score } of ranked) {
        const origins = sourceOrigins.get(document.content.canonicalUrl) ?? [];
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
          sourceIds:
            admittedSources.get(key(document)) ??
            (await store.provenance(userId, document.id)),
          ...(origins.length ? { discoveryOrigins: origins } : {}),
          relatedDocumentIds: await store.relatedDocuments(userId, document),
          overlappingDocumentIds: pool
            .filter((other) => similarTitles(document, other))
            .map((other) => other.id)
            .slice(0, 20),
        });
      }
      return result;
    });
  return {
    search,
    searchEvidence: (
      userId: string,
      context: LearnerContext,
      input: DiscoveryQuery,
      stable = false,
    ) => search(userId, input, context, stable),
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
          !(await notQuarantined(latest)) ||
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
          !(await notQuarantined(document)) ||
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
      search(userId, {
        ...input,
        limit: Math.min(100, input.limit * 5),
      }).pipe(
        Effect.flatMap((matches) =>
          attempt("discovery.research-scope", async () => {
            const allowed: DiscoveryMatch[] = [];
            const decisions: CandidateDecision[] = [];
            for (const [index, hit] of matches.entries()) {
              const accepted =
                (await notQuarantined(hit.document)) &&
                documentAllowed(
                  context,
                  hit.document,
                  await store.sourceNames(userId, hit.document.id),
                );
              if (accepted) allowed.push(hit);
              if (observe)
                decisions.push({
                  documentId: hit.document.id,
                  version: hit.document.version,
                  inputRank: index + 1,
                  outputRank: accepted ? allowed.length : null,
                  reason: accepted ? "selected" : "scope-excluded",
                  discoveryOnly: hit.document.content.discoveryOnly === true,
                  hasDescription: Boolean(hit.document.content.description),
                  score: hit.score,
                });
              if (allowed.length >= input.limit) {
                if (observe)
                  for (const [tailIndex, tail] of matches
                    .slice(index + 1)
                    .entries()) {
                    decisions.push({
                      documentId: tail.document.id,
                      version: tail.document.version,
                      inputRank: index + tailIndex + 2,
                      outputRank: null,
                      reason: "not-examined-capacity",
                      discoveryOnly:
                        tail.document.content.discoveryOnly === true,
                      hasDescription: Boolean(
                        tail.document.content.description,
                      ),
                      score: tail.score,
                    });
                  }
                break;
              }
            }
            observe?.({
              stage: "discovery-scope",
              limit: input.limit,
              entries: decisions,
            });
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
  static withObserver(observe: DecisionObserver) {
    return this.layer.pipe(
      Layer.provide(Layer.succeed(DecisionDiagnostics, observe)),
    );
  }
}
