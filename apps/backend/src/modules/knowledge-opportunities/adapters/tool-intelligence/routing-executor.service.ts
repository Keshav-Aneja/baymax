import { Effect, Layer } from "effect";
import {
  ResearchGateway,
  ScholarlyResearch,
  FullTextAcquisition,
  EmergingResearch,
  Sources,
  Discovery,
  Orchestration,
} from "@baymax/knowledge-opportunity-engine/services";
import { ResearchOrchestration } from "@baymax/research-curation-engine/services";
import { RoutingExecutor } from "@baymax/knowledge-opportunity-engine/tool-intelligence";
import { LearnerReader } from "@baymax/knowledge-opportunity-engine/learner-context";
import { classifyEvidence } from "@baymax/knowledge-opportunity-engine/policies/evidence-eligibility";
import { OpportunityError } from "@baymax/knowledge-opportunity-engine/errors";
import type {
  RoutingStep,
  RoutingPlan,
  RoutingStepResult,
  ToolExecution,
} from "@baymax/contracts/knowledge-opportunities";
import { mapCapabilities } from "./capability.mapper.ts";
export const routingExecutorLayer = Layer.effect(
  RoutingExecutor,
  Effect.gen(function* () {
    const gateway = yield* ResearchGateway,
      papers = yield* ScholarlyResearch,
      signals = yield* EmergingResearch,
      acquisition = yield* FullTextAcquisition,
      sources = yield* Sources,
      discovery = yield* Discovery,
      learner = yield* LearnerReader,
      orchestration = yield* Orchestration,
      research = yield* ResearchOrchestration;
    const orchestrationDependencies =
      yield* Effect.context<
        Effect.Effect.Context<ReturnType<typeof orchestration.run>>
      >();
    function execute(owner: string, step: RoutingStep) {
      return Effect.gen(function* () {
        const op = step.operation;
        let executions: ToolExecution[];
        let status: RoutingStepResult["status"];
        if (op.kind === "search") {
          const result = yield* gateway.search(owner, {
            query: op.query,
            providers: [op.provider],
            limit: op.limit,
            consent: true,
          });
          executions = result.executions;
          status = result.status;
        } else if (op.kind === "scholarly") {
          const result = yield* papers.run(owner, op.request);
          executions = result.executions;
          status = result.status;
        } else if (op.kind === "emerging") {
          const result = yield* signals.run(owner, op.request);
          executions = result.executions;
          status = result.status;
        } else {
          const result = yield* acquisition.run(owner, op.request);
          executions = [result.execution];
          status =
            result.execution.status === "reserved"
              ? "uncertain"
              : result.execution.status;
        }
        const documentIds = [
          ...new Set(executions.flatMap((e) => e.documentIds)),
        ];
        const eligibleEvidenceIds: string[] = [];
        if (documentIds.length) {
          const context = yield* learner.read(owner);
          for (const id of documentIds) {
            const current = (yield* sources.versions(owner, id)).at(-1);
            if (!current) continue;
            const known = yield* discovery.knownDocument(
              owner,
              context,
              id,
              current.version,
            );
            if (
              known &&
              classifyEvidence(known.document, known.sourceIds, true).kind ===
                "candidate"
            )
              eligibleEvidenceIds.push(id);
          }
        }
        return {
          status,
          executionIds: executions.map((e) => e.id),
          documentIds,
          calls: executions.filter((e) => e.reserved).length,
          newVersions: executions.reduce(
            (n, e) => n + e.inserted + e.revised,
            0,
          ),
          eligibleEvidenceIds,
        } satisfies RoutingStepResult;
      });
    }
    return {
      capabilities: () =>
        Effect.gen(function* () {
          return mapCapabilities(
            yield* gateway.capabilities(),
            yield* papers.capabilities(),
            yield* signals.capabilities(),
            (yield* acquisition.capabilities()).quota,
          );
        }),
      execute,
      research: (owner: string, plan: RoutingPlan) =>
        Effect.gen(function* () {
          const result = yield* orchestration
            .run(owner, {
              mode: "personalized",
              maxQueries: 10,
              maxExternalQueries: 0,
              maxMinutes: plan.input.maxMinutes,
              useModel: false,
            })
            .pipe(Effect.provide(orchestrationDependencies));
          const cycle = yield* research.run(owner, {
            id: "routing-" + plan.id,
            mode: "personalized",
            ranking: {
              mode: "mastery",
              maxRuns: 1,
              budget: {
                maxDocuments: 25,
                maxIterations: 8,
                maxTokens: 0,
                maxCostMicros: 0,
              },
            },
            maxMinutes: plan.input.maxMinutes,
            useModel: false,
            runIds: [],
          });
          return {
            discoveryRunId: result.id,
            cycleId: cycle.id,
            qualifiedOpportunities: result.qualifiedOpportunityIds.length,
            technicalPackages: cycle.metrics.qualifiedPackages,
            status:
              result.status === "succeeded" && cycle.status === "completed"
                ? ("completed" as const)
                : ("partial" as const),
          };
        }).pipe(
          Effect.mapError(
            () =>
              new OpportunityError({
                kind: "StorageFailure",
                message: "Local routing research could not complete",
              }),
          ),
        ),
    };
  }),
);
