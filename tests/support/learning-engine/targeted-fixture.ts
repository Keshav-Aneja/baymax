import { LearnerContext } from "@baymax/contracts/user-preference-engine";
import {
  LearningIntent,
  DocumentInput,
  KnowledgeOpportunity,
} from "@baymax/contracts/knowledge-opportunities";
import { ResearchRun } from "@baymax/contracts/research-curation";
import { buildObjectivePlan } from "@baymax/knowledge-opportunity-engine/policies/objective";
import {
  defineSource,
  normalizeDocument,
} from "@baymax/knowledge-opportunity-engine/policies/sources";
export const at = "2027-01-01T00:00:00.000Z";
export const context = LearnerContext.parse({
  contractVersion: 7,
  profile: {
    userId: "owner",
    version: 1,
    updatedAt: at,
    preferences: [],
    goals: [],
    knowledge: [],
    behaviour: [],
    context: [],
    exploration: [],
  },
  topics: [
    {
      id: "cache",
      kind: "concept",
      label: "Cache memory",
      aliases: ["Cache storage"],
    },
    { id: "network", kind: "concept", label: "Network", aliases: [] },
  ],
  evidenceIds: [],
  effective: {
    interests: [],
    exclusions: [],
    goals: [],
    sources: [],
    content: {},
    behaviour: [],
    knowledge: [],
    knowledgeGaps: [],
    context: [],
    focusPriorities: [],
    learningBudgetMinutes: 60,
    exploration: [],
    explorationBudget: { percent: 0, editionSize: 10, evidenceIds: [] },
  },
});
export function plan(
  objective = "Explain how cache memory limits concurrent requests",
  minutes = 8,
) {
  const intent = LearningIntent.parse({
    id: "intent",
    userId: "owner",
    profileVersion: 1,
    mode: "mastery",
    objective,
    topicIds: ["cache"],
    prerequisiteConceptIds: [],
    knownConceptIds: [],
    targetConceptIds: ["cache"],
    researchQuestions: [objective],
    query: "Cache memory",
    difficulty: "intermediate",
    estimatedMinutes: minutes,
    reason: "Explicit goal",
    evidenceIds: [],
  });
  return buildObjectivePlan(context, intent).plan;
}
export const source = defineSource(
  "owner",
  { kind: "manual", name: "Test evidence", access: "private" },
  at,
);
export function doc(text: string, path: string, title = "Cache memory") {
  return normalizeDocument(
    "owner",
    source,
    DocumentInput.parse({
      title,
      canonicalUrl: "https://example.invalid/" + path,
      type: "article",
      description: text,
    }),
    at,
  );
}
export function run() {
  const budget = {
    maxDocuments: 12,
    maxIterations: 5,
    maxTokens: 0,
    maxCostMicros: 0,
  };
  const opportunity = KnowledgeOpportunity.parse({
    id: "op",
    userId: "owner",
    profileVersion: 1,
    title: "Cache memory",
    topicIds: ["cache"],
    candidateDocumentIds: [],
    candidates: [],
    origin: "learning_plan",
    status: "qualified",
    discoveredAt: at,
    updatedAt: at,
    discoveryReason: "Fixture",
    evidenceIds: [],
    priority: 1,
    estimatedMinutes: 8,
  });
  return ResearchRun.parse({
    id: "run",
    userId: "owner",
    rankingBatchId: "batch",
    profileVersion: 1,
    opportunity,
    status: "checking_gaps",
    depth: "deep",
    budget,
    usage: {
      maxDocuments: 0,
      maxIterations: 0,
      maxTokens: 0,
      maxCostMicros: 0,
    },
    createdAt: at,
    updatedAt: at,
  });
}
