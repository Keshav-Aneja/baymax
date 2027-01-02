import { FreeResponses } from "@baymax/learning-session-engine/free-response-service";
import { CurriculumProgression } from "@baymax/learning-session-engine/progression-service";
import {
  curriculumFreeResponseAuthorityLayer,
  curriculumProgressionAuthorityLayer,
} from "../modules/learning-sessions/adapters/curriculum-progression.service.ts";
import {
  responseAdviceLayer,
  unavailableResponseAdviceLayer,
} from "../modules/learning-sessions/adapters/free-response-advisor.service.ts";
import {
  InstructionalAuthoring,
  InstructionalModel,
  InstructionalModelError,
} from "@baymax/learning-session-engine/authoring";
import { InstructionalDrafts } from "@baymax/learning-session-engine/drafts";
import {
  instructionalModelLayer,
  instructionalModelLayerWithCriticFormatterAndTechnical,
  InstructionalCriticClient,
  InstructionalFormatClient,
  InstructionalTechnicalCriticClient,
} from "../modules/learning-sessions/adapters/instructional-model.service.ts";
import { curriculumDraftAuthorityLayer } from "../modules/learning-sessions/adapters/curriculum-experience.service.ts";
import { Curricula } from "@baymax/knowledge-opportunity-engine/curriculum-service";
import {
  noCurriculumProposer,
  noSubjectExpert,
} from "@baymax/knowledge-opportunity-engine/curriculum";
import { subjectExpertLayer } from "../modules/knowledge-opportunities/adapters/subject-expert.service.ts";
import {
  curriculumProposerLayer,
  curriculumProposerLayerWithCritic,
  CurriculumCriticClient,
} from "../modules/knowledge-opportunities/adapters/curriculum-proposer.service.ts";
import { githubRawDocumentProviderLayer } from "../modules/knowledge-opportunities/providers/emerging/github-raw-document.service.ts";
import { pinnedGithubTextLayer } from "@baymax/clients/http";
import { GithubDocumentAcquisition } from "@baymax/knowledge-opportunity-engine/github-document-acquisition";
import { githubDocumentProviderLayer } from "../modules/knowledge-opportunities/providers/emerging/github-document.service.ts";
import { verificationModelLayer } from "../modules/research-curation/adapters/verification.service.ts";
import { noVerificationModel } from "@baymax/research-curation-engine/verification";
import { routingExecutorLayer } from "../modules/knowledge-opportunities/adapters/tool-intelligence/routing-executor.service.ts";
import { emergingRegistryLayer } from "../modules/knowledge-opportunities/providers/emerging/registry.service.ts";
import { acquisitionProviderLayer } from "../modules/knowledge-opportunities/providers/acquisition/registry.service.ts";
import {
  PublicDocumentHttpClient,
  publicDocumentHttpLayer,
} from "@baymax/clients/http";
import { scholarlyRegistryLayer } from "../modules/knowledge-opportunities/providers/scholarly/registry.service.ts";
import {
  ResearchAdvisor,
  noResearchAdvisor,
} from "@baymax/research-curation-engine/research-advisor";
import { Materials, Sessions } from "@baymax/learning-session-engine/services";
import { LearningSessionMode } from "@baymax/learning-session-engine/authority";
import { materialAuthorityLayer } from "../modules/learning-sessions/adapters/material-authority.service.ts";
import { reviewedTeachingMaterialsLayer } from "../modules/learning-sessions/adapters/teaching-materials.service.ts";
import { sessionAuthorityLayer } from "../modules/learning-sessions/adapters/session-authority.service.ts";
import {
  searchRegistryLayer,
  type SearchConfiguration,
} from "../modules/knowledge-opportunities/providers/research-gateway/registry.service.ts";
import { queryAdvisorLayer } from "../modules/knowledge-opportunities/adapters/query-advisor.service.ts";
import {
  LearningTreatment,
  learningFeatures,
} from "@baymax/contracts/learning-engine/treatment";
import { KnowledgeLearningTreatment } from "@baymax/knowledge-opportunity-engine/learning-treatment";
import { ResearchLearningTreatment } from "@baymax/research-curation-engine/learning-treatment";
import type { DecisionObserver } from "@baymax/knowledge-opportunity-engine/decision-observer";
import { noQueryAdvisor } from "@baymax/knowledge-opportunity-engine/query-advisor";
import { learnerReaderLayer } from "../modules/knowledge-opportunities/adapters/learner-context.service.ts";
import {
  RoutingResearch,
  ResearchGateway,
  ScholarlyResearch,
  FullTextAcquisition,
  EmergingResearch,
  Sources,
  Discovery,
  SourceIntelligence,
  LearningPlanner,
  Exploration,
  OpportunityBank,
  Orchestration,
} from "@baymax/knowledge-opportunity-engine/services";
import {
  AdvancedVerification,
  CandidateRanking,
  ResearchRuns,
  InvestigationEngine,
  EvidenceEngine,
  SynthesisEngine,
  GapResolution,
  Curator,
  ResearchMemory,
  ResearchHandoffGate,
  LessonHandoffGate,
  ResearchOrchestration,
} from "@baymax/research-curation-engine/services";
import { synthesisAdvisorLayer } from "../modules/research-curation/adapters/synthesis-advisor.service.ts";
import {
  TeachingMaterials,
  noTeachingMaterials,
} from "@baymax/research-curation-engine/teaching-materials";
import { noSynthesisAdvisor } from "@baymax/research-curation-engine/synthesis-advisor";
import { claimExtractorLayer } from "../modules/research-curation/adapters/claim-extractor.service.ts";
import { noClaimExtractor } from "@baymax/research-curation-engine/extractor";
import { makeResearchRetrievalLayer } from "../modules/research-curation/adapters/research-retrieval.service.ts";
import { researchPlannerLayer } from "../modules/research-curation/adapters/research-planner.service.ts";
import { noResearchPlanner } from "@baymax/research-curation-engine/planner";
import { researchInputLayer } from "../modules/research-curation/adapters/research-input.service.ts";
import { postgresRepositories } from "@baymax/persistence/postgres";
import { PublicHttpClient, publicHttpLayer } from "@baymax/clients/http";
import { connectorsLayer } from "../modules/knowledge-opportunities/providers/connectors.service.ts";
import { Effect, Layer, ManagedRuntime } from "effect";
import { servicesLayer } from "@baymax/user-preference-engine/services";
import {
  AgentClient,
  agentClientLayer,
  type AgentProviderConfig,
} from "@baymax/clients/agent";
import { httpClientLayer } from "@baymax/clients/http";
import { createModelInterpreter } from "../modules/user-preference-engine/adapters/model-interpreter.ts";

export type ModelRoles = {
  readonly reasoning?: string;
  readonly curriculumPlanner?: string;
  readonly expert?: string;
  readonly teaching?: string;
  readonly critic?: string;
};

export function createRuntime(
  connectionString: string,
  model?: AgentProviderConfig,
  transport?: typeof fetch,
  publicNetwork: Layer.Layer<PublicHttpClient> = publicHttpLayer(),
  searchConfig: SearchConfiguration = {},
  decisionObserver?: DecisionObserver,
  treatment: LearningTreatment = "legacy",
  teachingMaterials?: Layer.Layer<TeachingMaterials>,
  advisorExperiment?: Layer.Layer<ResearchAdvisor>,
  documentNetwork: Layer.Layer<PublicDocumentHttpClient> = publicDocumentHttpLayer(),
  modelRoles: ModelRoles = {},
) {
  const policy = LearningTreatment.parse(treatment);
  if (advisorExperiment && model)
    throw Error("Offline advisor experiments cannot compose a live model");
  const advisor = advisorExperiment ?? noResearchAdvisor;
  const agent =
    model === undefined
      ? undefined
      : agentClientLayer(model).pipe(Layer.provide(httpClientLayer(transport)));
  // Preserve the common provider boundary and credentials. A role overrides
  // the model name only; no hidden provider substitution or fallback.
  const roleAgent = (name?: string) =>
    model && name
      ? agentClientLayer({ ...model, model: name }).pipe(
          Layer.provide(httpClientLayer(transport)),
        )
      : undefined;
  const reasoningAgent = roleAgent(modelRoles.reasoning) ?? agent;
  const teachingAgent = roleAgent(modelRoles.teaching) ?? reasoningAgent;
  const criticAgent = roleAgent(modelRoles.critic) ?? reasoningAgent;
  const curriculumAgent =
    roleAgent(modelRoles.curriculumPlanner) ?? reasoningAgent;
  const expertAgent = roleAgent(modelRoles.expert) ?? reasoningAgent;
  const curriculumLayer =
    curriculumAgent && criticAgent
      ? curriculumProposerLayerWithCritic.pipe(
          Layer.provide(
            Layer.merge(
              curriculumAgent,
              Layer.effect(CurriculumCriticClient, AgentClient).pipe(
                Layer.provide(criticAgent),
              ),
            ),
          ),
        )
      : curriculumAgent
        ? curriculumProposerLayer.pipe(Layer.provide(curriculumAgent))
        : noCurriculumProposer;
  const expertLayer = expertAgent
    ? subjectExpertLayer.pipe(Layer.provide(expertAgent))
    : noSubjectExpert;
  const layer =
    agent === undefined
      ? servicesLayer()
      : Layer.unwrapEffect(
          Effect.map(AgentClient, (client) =>
            servicesLayer(createModelInterpreter(client)),
          ),
        ).pipe(Layer.provide(agent));
  const repositories = postgresRepositories(connectionString);
  const learner = layer.pipe(Layer.provide(repositories));
  const connectors = connectorsLayer.pipe(Layer.provide(publicNetwork));
  const search = searchRegistryLayer(searchConfig).pipe(
    Layer.provide(Layer.merge(connectors, httpClientLayer(transport))),
  );
  const discovery = decisionObserver
    ? Discovery.withObserver(decisionObserver)
    : Discovery.layer;
  const opportunityBank = decisionObserver
    ? OpportunityBank.withObserver(decisionObserver)
    : OpportunityBank.layer;
  const knowledge = Layer.mergeAll(
    GithubDocumentAcquisition.layer.pipe(
      Layer.provide(
        githubRawDocumentProviderLayer(searchConfig.githubRawDocument).pipe(
          Layer.provide(pinnedGithubTextLayer(transport)),
        ),
      ),
      Layer.provide(
        githubDocumentProviderLayer(searchConfig.githubDocument).pipe(
          Layer.provide(httpClientLayer(transport)),
        ),
      ),
    ),
    ResearchGateway.layer.pipe(Layer.provide(search)),
    EmergingResearch.layer.pipe(
      Layer.provide(
        emergingRegistryLayer(searchConfig).pipe(
          Layer.provide(Layer.merge(connectors, httpClientLayer(transport))),
        ),
      ),
    ),

    FullTextAcquisition.layer.pipe(
      Layer.provide(
        acquisitionProviderLayer(searchConfig.acquisition).pipe(
          Layer.provide(documentNetwork),
        ),
      ),
    ),
    ScholarlyResearch.layer.pipe(
      Layer.provide(
        scholarlyRegistryLayer(searchConfig).pipe(
          Layer.provide(httpClientLayer(transport)),
        ),
      ),
    ),
    Sources.layer,
    Curricula.layer.pipe(
      Layer.provide(Layer.merge(curriculumLayer, expertLayer)),
    ),
    discovery,
    SourceIntelligence.layer,
    LearningPlanner.layer.pipe(
      Layer.provide(Layer.succeed(KnowledgeLearningTreatment, policy)),
    ),
    Exploration.layer,
    opportunityBank.pipe(
      Layer.provide(discovery),
      Layer.provide(Layer.succeed(KnowledgeLearningTreatment, policy)),
    ),
    Orchestration.layer.pipe(
      Layer.provide(Layer.succeed(KnowledgeLearningTreatment, policy)),
    ),
  ).pipe(
    Layer.provide(repositories),
    Layer.provideMerge(learnerReaderLayer),
    Layer.provideMerge(
      agent ? queryAdvisorLayer.pipe(Layer.provide(agent)) : noQueryAdvisor,
    ),
    Layer.provide(learner),
    Layer.provide(connectors),
  );
  const authoringAuthority = materialAuthorityLayer.pipe(
    Layer.provide(Layer.mergeAll(repositories, knowledge, learner)),
  );
  const materials = Materials.layer.pipe(
    Layer.provide(authoringAuthority),
    Layer.provide(repositories),
  );
  const teaching =
    teachingMaterials ??
    (learningFeatures(policy).learningSessions
      ? reviewedTeachingMaterialsLayer.pipe(
          Layer.provide(materials),
          Layer.provide(repositories),
        )
      : noTeachingMaterials);
  const lessonHandoff = LessonHandoffGate.layer.pipe(
    Layer.provide(ResearchMemory.layer),
    Layer.provide(Layer.succeed(ResearchLearningTreatment, policy)),
  );
  const researchStages = Layer.mergeAll(
    CandidateRanking.layer.pipe(
      Layer.provide(Layer.succeed(ResearchLearningTreatment, policy)),
    ),
    ResearchRuns.layer,
    InvestigationEngine.layer.pipe(
      Layer.provide(Layer.succeed(ResearchLearningTreatment, policy)),
    ),
    EvidenceEngine.layer.pipe(
      Layer.provide(Layer.succeed(ResearchLearningTreatment, policy)),
    ),
    SynthesisEngine.layer,
    GapResolution.layer.pipe(
      Layer.provide(Layer.succeed(ResearchLearningTreatment, policy)),
    ),
    Curator.layer.pipe(
      Layer.provide(lessonHandoff),
      Layer.provide(Layer.succeed(ResearchLearningTreatment, policy)),
    ),
    ResearchMemory.layer,
    AdvancedVerification.layer.pipe(
      Layer.provide(
        agent && model?.researchPricing
          ? verificationModelLayer(model).pipe(Layer.provide(agent))
          : noVerificationModel,
      ),
    ),
  );
  const handoff = ResearchHandoffGate.layer.pipe(
    Layer.provide(Layer.succeed(ResearchLearningTreatment, policy)),
    Layer.provide(researchStages),
    Layer.provide(lessonHandoff),
  );
  const research = Layer.mergeAll(
    researchStages,
    handoff,
    lessonHandoff,
    ResearchOrchestration.layer.pipe(
      Layer.provide(Layer.merge(researchStages, handoff)),
    ),
  ).pipe(
    Layer.provide(repositories),
    Layer.provide(teaching),
    Layer.provide(
      researchInputLayer.pipe(
        Layer.provide(advisor),
        Layer.provide(Layer.succeed(ResearchLearningTreatment, policy)),
      ),
    ),
    Layer.provide(
      makeResearchRetrievalLayer(decisionObserver, policy).pipe(
        Layer.provide(advisor),
        Layer.provide(learner),
        Layer.provide(repositories),
      ),
    ),
    Layer.provide(
      agent && model?.researchPricing
        ? synthesisAdvisorLayer(model.researchPricing).pipe(
            Layer.provide(agent),
          )
        : noSynthesisAdvisor,
    ),
    Layer.provide(
      agent && model?.researchPricing
        ? claimExtractorLayer(model.researchPricing).pipe(Layer.provide(agent))
        : noClaimExtractor,
    ),
    Layer.provide(
      agent && model?.researchPricing
        ? researchPlannerLayer(model.researchPricing).pipe(Layer.provide(agent))
        : noResearchPlanner,
    ),
    Layer.provide(Layer.merge(learner, knowledge)),
  );
  const routing = RoutingResearch.layer.pipe(
    Layer.provide(
      routingExecutorLayer.pipe(
        Layer.provide(Layer.mergeAll(knowledge, research, learner)),
      ),
    ),
    Layer.provide(repositories),
  );
  const noInstructionalModel = Layer.succeed(InstructionalModel, {
    draft: () =>
      Effect.fail(new InstructionalModelError({ kind: "unavailable" })),
    critique: () =>
      Effect.fail(new InstructionalModelError({ kind: "unavailable" })),
  });
  const instruction = InstructionalAuthoring.layer.pipe(
    Layer.provide(
      teachingAgent && criticAgent && agent
        ? instructionalModelLayerWithCriticFormatterAndTechnical.pipe(
            Layer.provide(
              Layer.mergeAll(
                teachingAgent,
                Layer.effect(InstructionalCriticClient, AgentClient).pipe(
                  Layer.provide(criticAgent),
                ),
                Layer.effect(InstructionalFormatClient, AgentClient).pipe(
                  Layer.provide(agent),
                ),
                Layer.effect(
                  InstructionalTechnicalCriticClient,
                  AgentClient,
                ).pipe(Layer.provide(criticAgent)),
              ),
            ),
          )
        : teachingAgent
          ? instructionalModelLayer.pipe(Layer.provide(teachingAgent))
          : noInstructionalModel,
    ),
  );
  const instructionalDrafts = InstructionalDrafts.layer.pipe(
    Layer.provide(curriculumDraftAuthorityLayer.pipe(Layer.provide(knowledge))),
    Layer.provide(materials),
    Layer.provide(repositories),
  );
  const progressionSupport = Layer.mergeAll(
    knowledge,
    repositories,
    instructionalDrafts,
  );
  const freeResponses = FreeResponses.layer.pipe(
    Layer.provide(
      curriculumFreeResponseAuthorityLayer.pipe(
        Layer.provide(progressionSupport),
      ),
    ),
    Layer.provide(
      criticAgent
        ? responseAdviceLayer.pipe(Layer.provide(criticAgent))
        : unavailableResponseAdviceLayer,
    ),
    Layer.provide(repositories),
  );
  const curriculumProgression = CurriculumProgression.layer.pipe(
    Layer.provide(
      curriculumProgressionAuthorityLayer.pipe(
        Layer.provide(progressionSupport),
      ),
    ),
    Layer.provide(repositories),
  );
  const sessionAuthority = sessionAuthorityLayer.pipe(
    Layer.provide(Layer.mergeAll(materials, repositories, research)),
  );
  const sessions = Sessions.layer.pipe(
    Layer.provide(sessionAuthority),
    Layer.provide(authoringAuthority),
    Layer.provide(repositories),
    Layer.provide(
      Layer.succeed(
        LearningSessionMode,
        learningFeatures(policy).learningSessions,
      ),
    ),
  );
  return ManagedRuntime.make(
    Layer.mergeAll(
      learner,
      knowledge,
      research,
      materials,
      sessions,
      advisor,
      routing,
      instruction,
      instructionalDrafts,
      freeResponses,
      curriculumProgression,
    ),
  );
}
export type AppRuntime = ReturnType<typeof createRuntime>;
