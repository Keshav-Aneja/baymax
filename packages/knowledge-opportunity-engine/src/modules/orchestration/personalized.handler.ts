import { Effect } from "effect";
import type {
  DiscoveryRun,
  KnowledgeOpportunity,
  PersonalizedRequest,
} from "@baymax/contracts/knowledge-opportunities";
import { LearnerReader } from "../../ports/learner-context.ts";
import { QueryAdvisor } from "../../ports/query-advisor.ts";
import { LearningPlanner } from "../learning-planner/learning.service.ts";
import { Exploration } from "../exploration/exploration.service.ts";
import { OpportunityBank } from "../opportunities/opportunities.service.ts";
import { SourceIntelligence } from "../source-intelligence/source-intelligence.service.ts";
import { ResearchGateway } from "../research-gateway/gateway.service.ts";
import { Sources } from "../sources/sources.service.ts";
import { OpportunityError } from "../../shared/errors.ts";
import { blockedTopic } from "../learning-planner/learning-graph.policy.ts";
import {
  recordIngestion,
  recordOpportunities,
} from "./orchestration.policy.ts";

export function personalizedDiscovery(
  userId: string,
  input: PersonalizedRequest,
  run: DiscoveryRun,
  targeted = false,
) {
  return Effect.gen(function* () {
    if (input.maxQueries === 0) {
      run.errors.push({
        stage: "query-budget",
        code: "deferred-no-query-budget",
      });
      return;
    }
    const learner = yield* LearnerReader;
    const adviser = yield* QueryAdvisor;
    const planner = yield* LearningPlanner;
    const exploration = yield* Exploration;
    const bank = yield* OpportunityBank;
    const sources = yield* Sources;
    const gateway = yield* ResearchGateway;
    const intelligence = yield* SourceIntelligence;
    const context = yield* learner.read(userId);
    const totalMinutes = Math.min(
      input.maxMinutes,
      context.effective.learningBudgetMinutes ?? input.maxMinutes,
    );
    const hypotheses = yield* exploration.generate(userId, {
      maxHypotheses: 10,
      maxMinutes: totalMinutes,
    });
    run.metrics.explorationMinutes = hypotheses.reduce(
      (sum, h) => sum + h.estimatedMinutes,
      0,
    );
    const plan = yield* planner.generate(userId, {
      maxMinutes: Math.max(1, totalMinutes - run.metrics.explorationMinutes),
      maxIntents: Math.min(20, input.maxQueries),
    });
    if (plan.profileVersion !== context.profile.version)
      return yield* Effect.fail(
        new OpportunityError({
          kind: "Conflict",
          message: "Learner profile changed while planning",
        }),
      );
    run.profileVersion = plan.profileVersion;
    run.planId = plan.id;
    run.metrics.plannedMinutes = plan.intents.reduce(
      (sum, i) => sum + i.estimatedMinutes,
      0,
    );
    const advice = new Map<string, string>();
    if (input.useModel && plan.intents.length) {
      if (!adviser.enabled)
        run.errors.push({
          stage: "query-advice",
          code: "model-not-configured",
        });
      else {
        run.metrics.modelCalls++;
        const result = yield* Effect.either(adviser.advise(plan.intents));
        if (result._tag === "Left")
          run.errors.push({ stage: "query-advice", code: result.left.kind });
        else
          for (const entry of result.right.queries)
            if (
              plan.intents.some((i) => i.id === entry.intentId) &&
              !advice.has(entry.intentId)
            )
              advice.set(entry.intentId, entry.query);
      }
    }
    const reserve = Math.min(
      input.maxExternalQueries,
      Math.max(0, input.maxQueries - 1),
    );
    const first = yield* bank.build(
      userId,
      {
        planId: plan.id,
        hypothesisIds: hypotheses.map((h) => h.id),
        maxQueries: Math.max(
          1,
          input.maxQueries - reserve - (targeted && reserve > 0 ? 1 : 0),
        ),
        maxCandidatesPerIntent: 5,
      },
      { advice },
    );
    run.metrics.queries = first.queries;
    const records = new Map<string, KnowledgeOpportunity>(
      first.opportunities.map((o) => [o.id, o]),
    );
    // Opt-in only. External requests receive a canonical topic label, never the learner profile or model-generated query.
    const targets = new Set<string>();
    const crossrefExcluded = context.effective.sources.some(
      (s) =>
        s.value === "exclude" && s.source.toLowerCase().includes("crossref"),
    );
    if (input.externalProviders || !crossrefExcluded) {
      for (const opportunity of first.opportunities.filter(
        (o) => o.status === "discovered" && o.learningIntentId,
      )) {
        if (
          run.metrics.externalQueries >= reserve ||
          (targeted
            ? run.metrics.queries + run.metrics.externalQueries
            : run.metrics.queries + targets.size) >= input.maxQueries
        )
          break;
        const intent = plan.intents.find(
          (i) => i.id === opportunity.learningIntentId,
        );
        const id = intent?.topicIds.at(-1);
        const topic = context.topics.find((t) => t.id === id);
        if (!intent || !topic || blockedTopic(context, topic.id)) continue;
        const latest = yield* learner.read(userId);
        if (latest.profile.version !== context.profile.version)
          return yield* Effect.fail(
            new OpportunityError({
              kind: "Conflict",
              message: "Learner profile changed before external retrieval",
            }),
          );
        if (input.externalProviders) {
          const providers = input.externalProviders
            .filter(
              (provider) =>
                !context.effective.sources.some(
                  (s) =>
                    s.value === "exclude" &&
                    s.source.toLowerCase().includes(provider),
                ),
            )
            .slice(
              0,
              Math.min(
                reserve - run.metrics.externalQueries,
                targeted
                  ? input.maxQueries -
                      run.metrics.queries -
                      run.metrics.externalQueries
                  : reserve,
              ),
            );
          if (!providers.length) continue;
          // A failure or deferral consumes the planned branch allocation even if no outbound request was made.
          run.metrics.externalQueries += providers.length;
          const result = yield* gateway.search(userId, {
            query: topic.label.slice(0, 300),
            providers,
            limit: 10,
            consent: true,
          });
          run.toolExecutionIds ??= [];
          for (const execution of result.executions) {
            run.toolExecutionIds.push(execution.id);
            if (execution.reserved) run.metrics.sourcePolls++;
            run.metrics.inserted += execution.inserted;
            run.metrics.revised += execution.revised;
            run.metrics.unchanged += execution.unchanged;
            if (execution.status === "succeeded") targets.add(intent.id);
            else {
              run.metrics.sourceFailures++;
              run.errors.push({
                stage: "gateway-retrieval",
                code:
                  execution.provider +
                  ":" +
                  (execution.reason ?? execution.status),
              });
            }
          }
          continue;
        }
        const source = yield* sources.register(userId, {
          kind: "crossref",
          targeted: true,
          name: ("Targeted Crossref: " + topic.label).slice(0, 160),
          access: "private",
          query: topic.label.slice(0, 300),
        });
        yield* intelligence.monitor(userId, {
          sourceId: source.id,
          status: "trial",
        });
        run.metrics.externalQueries++;
        run.metrics.sourcePolls++;
        const fetched = yield* Effect.either(
          sources
            .sync(userId, source.id)
            .pipe(
              Effect.ensuring(
                intelligence
                  .monitor(userId, { sourceId: source.id, status: "paused" })
                  .pipe(Effect.ignore),
              ),
            ),
        );
        if (fetched._tag === "Left") {
          run.metrics.sourceFailures++;
          run.errors.push({
            stage: "targeted-retrieval",
            code: fetched.left.kind,
          });
          continue;
        }
        recordIngestion(run, fetched.right);
        if (fetched.right.status === "succeeded") targets.add(intent.id);
      }
    }
    if (targets.size) {
      const second = yield* bank.build(
        userId,
        {
          planId: plan.id,
          hypothesisIds: [],
          maxQueries: Math.max(
            0,
            input.maxQueries -
              run.metrics.queries -
              (targeted ? run.metrics.externalQueries : 0),
          ),
          maxCandidatesPerIntent: 5,
        },
        { intentIds: targets },
      );
      run.metrics.queries += second.queries;
      for (const item of second.opportunities) records.set(item.id, item);
    }
    const eligible = yield* bank.qualified(userId);
    recordOpportunities(
      run,
      [...records.values()],
      new Set(eligible.map((item) => item.id)),
    );
  });
}
