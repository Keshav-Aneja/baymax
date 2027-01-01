import { Context, Effect, Layer, Option } from "effect";
import {
  DecisionDiagnostics,
  type DecisionObserver,
} from "../../ports/decision-observer.ts";
import type {
  BuildOpportunityRequest,
  CandidateDocument,
  DirectOpportunityInput,
  KnowledgeOpportunity,
  OpportunityBuildResult,
  OpportunityTransition,
} from "@baymax/contracts/knowledge-opportunities";
import {
  KnowledgeStore,
  type KnowledgeRepository,
} from "../../ports/repository.ts";
import { LearnerReader } from "../../ports/learner-context.ts";
import { Discovery } from "../discovery/discovery.service.ts";
import { OpportunityError } from "../../shared/errors.ts";
import { attempt, now } from "../../shared/operation.ts";
import {
  allowedTopics,
  canAllocate,
  canTransitionOpportunity,
  expired,
  fromIntent,
  fromHypothesis,
  mergeDiscovery,
  opportunityId,
  feedbackPriority,
} from "./opportunity.policy.ts";
import {
  currentDocument,
  directCandidate,
  isEligible,
  qualifyMatches,
} from "./opportunity-qualification.service.ts";
const missing = (message: string) =>
  new OpportunityError({ kind: "NotFound", message });
const invalid = (message: string) =>
  new OpportunityError({ kind: "InvalidInput", message });

const makeOpportunityBank = Effect.gen(function* () {
  const observe = Option.getOrUndefined(
    yield* Effect.serviceOption(DecisionDiagnostics),
  );
  const store = yield* KnowledgeStore;
  const learner = yield* LearnerReader;
  const discovery = yield* Discovery;
  async function save(
    store: KnowledgeRepository,
    userId: string,
    item: KnowledgeOpportunity,
    at: string,
  ) {
    const next = mergeDiscovery(
      await store.findOpportunity(userId, item.id),
      item,
      at,
    );
    await store.saveOpportunity(next);
    return next;
  }
  return {
    build: (
      userId: string,
      input: BuildOpportunityRequest,
      options?: {
        intentIds?: ReadonlySet<string>;
        advice?: ReadonlyMap<string, string>;
      },
    ) =>
      Effect.gen(function* () {
        const context = yield* learner.read(userId);
        const at = yield* now;
        const plan = yield* attempt("opportunities.plan", () =>
          store.findLearningPlan(userId, input.planId),
        );
        if (!plan)
          return yield* Effect.fail(missing("Learning plan not found"));
        if (plan.profileVersion !== context.profile.version)
          return yield* Effect.fail(
            new OpportunityError({
              kind: "Conflict",
              message: "Regenerate the plan for the current learner profile",
            }),
          );
        const records: KnowledgeOpportunity[] = [];
        let queries = 0;
        for (const [index, intent] of plan.intents.entries()) {
          if (
            (options?.intentIds && !options.intentIds.has(intent.id)) ||
            !allowedTopics(context, intent.topicIds)
          )
            continue;
          let candidates: CandidateDocument[] = [];
          if (queries < input.maxQueries) {
            const hits = yield* discovery.search(userId, {
              query: intent.query.slice(0, 300),
              limit: Math.min(50, input.maxCandidatesPerIntent * 5),
            });
            queries++;
            candidates = yield* attempt("opportunities.qualify", () =>
              qualifyMatches(
                store,
                context,
                hits,
                intent.topicIds,
                input.maxCandidatesPerIntent,
                observe,
              ),
            );
          }
          const alternate = options?.advice?.get(intent.id);
          if (
            !candidates.length &&
            alternate &&
            alternate !== intent.query &&
            queries < input.maxQueries
          ) {
            const hits = yield* discovery.search(userId, {
              query: alternate,
              limit: Math.min(50, input.maxCandidatesPerIntent * 5),
            });
            queries++;
            candidates = yield* attempt("opportunities.qualify-advice", () =>
              qualifyMatches(
                store,
                context,
                hits,
                intent.topicIds,
                input.maxCandidatesPerIntent,
                observe,
              ),
            );
          }
          records.push(fromIntent(context, intent, candidates, at, index));
        }
        for (const id of [...new Set(input.hypothesisIds)]) {
          const hypothesis = yield* attempt("opportunities.hypothesis", () =>
            store.findHypothesis(userId, id),
          );
          if (!hypothesis)
            return yield* Effect.fail(
              missing("Exploration hypothesis not found"),
            );
          const topicIds = [
            hypothesis.anchorTopicId,
            hypothesis.targetTopicId,
          ].filter((id): id is string => id !== undefined);
          if (
            !allowedTopics(context, topicIds) ||
            hypothesis.status === "dismissed" ||
            hypothesis.status === "skipped"
          )
            continue;
          let candidates = yield* attempt(
            "opportunities.references",
            async () => {
              const selected: CandidateDocument[] = [];
              for (const ref of hypothesis.documents) {
                const found = await directCandidate(store, context, ref);
                if (found) selected.push(found);
                if (selected.length >= input.maxCandidatesPerIntent) break;
              }
              return selected;
            },
          );
          if (
            !candidates.length &&
            topicIds.length &&
            queries < input.maxQueries
          ) {
            const hits = yield* discovery.search(userId, {
              query: hypothesis.targetLabel.slice(0, 300),
              limit: Math.min(50, input.maxCandidatesPerIntent * 5),
            });
            queries++;
            candidates = yield* attempt(
              "opportunities.qualify-exploration",
              () =>
                qualifyMatches(
                  store,
                  context,
                  hits,
                  topicIds,
                  input.maxCandidatesPerIntent,
                  observe,
                ),
            );
          }
          records.push(fromHypothesis(context, hypothesis, candidates, at));
        }
        const latest = yield* learner.read(userId);
        if (latest.profile.version !== context.profile.version)
          return yield* Effect.fail(
            new OpportunityError({
              kind: "Conflict",
              message: "Learner profile changed during discovery; regenerate",
            }),
          );
        const opportunities = yield* attempt("opportunities.commit", () =>
          store.transaction(async (store) => {
            const saved: KnowledgeOpportunity[] = [];
            for (const item of records)
              saved.push(await save(store, userId, item, at));
            return saved;
          }),
        );
        return {
          profileVersion: context.profile.version,
          queries,
          opportunities,
        } satisfies OpportunityBuildResult;
      }),
    add: (userId: string, input: DirectOpportunityInput) =>
      Effect.gen(function* () {
        const context = yield* learner.read(userId);
        const at = yield* now;
        return yield* attempt("opportunities.import", () =>
          store.transaction(async (store) => {
            if (!allowedTopics(context, input.topicIds))
              throw invalid("Topic is unknown or excluded");
            const candidates: CandidateDocument[] = [];
            for (const id of [...new Set(input.documentIds)]) {
              const doc = await currentDocument(store, userId, id);
              if (!doc) throw missing("Document not found");
              const candidate = await directCandidate(store, context, {
                documentId: id,
                documentVersion: doc.version,
              });
              if (!candidate)
                throw invalid("Document is excluded or lacks provenance");
              candidates.push(candidate);
            }
            const manual = (await store.listSources(userId))
              .filter((source) => source.definition.kind === "manual")
              .map((s) => s.id);
            const origin = candidates.every((c) =>
              c.sourceIds.some((id) => manual.includes(id)),
            )
              ? "user_import"
              : "source_discovery";
            const item: KnowledgeOpportunity = {
              id: opportunityId(userId, [
                origin,
                [...input.documentIds].sort(),
                [...input.topicIds].sort(),
              ]),
              userId,
              profileVersion: context.profile.version,
              title: input.title,
              topicIds: input.topicIds,
              candidates,
              candidateDocumentIds: candidates.map((c) => c.documentId),
              origin,
              status: "qualified",
              discoveryReason: "Owner-selected source evidence",
              evidenceIds: [],
              priority: 0.8,
              estimatedMinutes: input.estimatedMinutes,
              discoveredAt: at,
              updatedAt: at,
            };
            return save(store, userId, item, at);
          }),
        );
      }),
    list: (userId: string) =>
      Effect.gen(function* () {
        const at = yield* now;
        return yield* attempt("opportunities.list", async () =>
          (await store.opportunities(userId)).map((item) =>
            expired(item, at) ? { ...item, status: "expired" as const } : item,
          ),
        );
      }),
    qualified: (userId: string) =>
      Effect.gen(function* () {
        const context = yield* learner.read(userId);
        const at = yield* now;
        return yield* attempt("opportunities.qualified", async () => {
          const feedback = await store.opportunityFeedback(userId);
          const eligible: KnowledgeOpportunity[] = [];
          for (const item of await store.opportunities(userId)) {
            if (
              (item.status === "qualified" || item.status === "deferred") &&
              (await isEligible(store, context, item, at))
            )
              eligible.push(item);
          }
          return eligible.sort(
            (a, b) =>
              feedbackPriority(b, feedback) - feedbackPriority(a, feedback) ||
              a.id.localeCompare(b.id),
          );
        });
      }),
    transition: (userId: string, input: OpportunityTransition) =>
      Effect.gen(function* () {
        const context = yield* learner.read(userId);
        const at = yield* now;
        return yield* attempt("opportunities.transition", () =>
          store.transaction(async (store) => {
            const item = await store.findOpportunity(userId, input.id);
            if (!item) throw missing("Opportunity not found");
            if (item.status === input.status) return item;
            if (!canTransitionOpportunity(item.status, input.status))
              throw invalid("Invalid opportunity lifecycle transition");
            if (
              input.status === "selected" &&
              (!(await isEligible(store, context, item, at)) ||
                !canAllocate(
                  context,
                  await store.opportunities(userId),
                  item,
                  at,
                  input.maxMinutes,
                ))
            )
              throw invalid(
                "Opportunity is no longer eligible or exceeds the edition budget",
              );
            if (expired(item, at) && input.status !== "expired")
              throw invalid("Opportunity has expired");
            const next: KnowledgeOpportunity = {
              ...item,
              status: input.status,
              updatedAt: at,
              ...(input.status === "selected"
                ? { selectionDate: at.slice(0, 10) }
                : {}),
            };
            await store.saveOpportunity(next);
            return next;
          }),
        );
      }),
  };
});
export class OpportunityBank extends Context.Tag("@baymax/OpportunityBank")<
  OpportunityBank,
  Effect.Effect.Success<typeof makeOpportunityBank>
>() {
  static readonly layer = Layer.effect(this, makeOpportunityBank);
  static withObserver(observe: DecisionObserver) {
    return this.layer.pipe(
      Layer.provide(Layer.succeed(DecisionDiagnostics, observe)),
    );
  }
}
