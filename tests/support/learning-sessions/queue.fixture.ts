import assert from "node:assert/strict";
import {
  LearnerContext,
  type AssessmentQuestion,
} from "@baymax/contracts/user-preference-engine";
import {
  Source,
  Document,
  DiscoveryRun,
  LearningPlan,
  ObjectivePlan,
} from "@baymax/contracts/knowledge-opportunities";
import {
  RankingResult,
  LessonHandoff,
} from "@baymax/contracts/research-curation";
import { Material, type SupportRef } from "@baymax/contracts/learning-sessions";
export type Call = (path: string, input?: object) => Promise<unknown>;
export async function prepareQueue(call: Call, suffix = "") {
  const id = "queue" + suffix,
    label = "Queue" + (suffix ? " " + suffix : ""),
    now = new Date().toISOString();
  const description =
    "In this " +
    label +
    ", an expired acknowledgement deadline triggers another delivery of the same message.";
  await call("/topics", { id, label, kind: "concept", aliases: [] });
  await call("/events", {
    id: "budget" + suffix,
    occurredAt: now,
    type: "exploration.budget",
    percent: 0,
    editionSize: 10,
  });
  const context = LearnerContext.parse(await call("/context"));
  await call("/events", {
    id: "goal" + suffix,
    occurredAt: now,
    type: "preferences.reviewed",
    expectedVersion: context.profile.version,
    changes: [
      {
        kind: "interest",
        topic: id,
        value: "interested",
        priority: "high",
        mode: "mastery",
      },
      {
        kind: "goal",
        topic: id,
        mode: "mastery",
        objective:
          "Explain why this " + label + " delivers the same message again.",
      },
    ],
  });
  const source = Source.parse(
    await call("/knowledge/sources", {
      kind: "manual",
      name: "Queue lesson fixture " + suffix,
      access: "private",
    }),
  );
  const importVersion = (text: string) =>
    call("/knowledge/imports", {
      sourceId: source.id,
      document: {
        canonicalUrl: "https://fixture.invalid/queue-lesson" + suffix,
        title: label,
        description: text,
        type: "article",
        access: "private",
      },
    });
  await importVersion(description);
  const docs = Document.array().parse(await call("/knowledge/documents"));
  const doc = docs.find(
    (d) =>
      d.content.canonicalUrl ===
      "https://fixture.invalid/queue-lesson" + suffix,
  );
  assert.ok(doc);
  const discovery = DiscoveryRun.parse(
    await call("/knowledge/orchestration/run", {
      mode: "personalized",
      maxMinutes: 60,
      maxQueries: 10,
      maxExternalQueries: 0,
      useModel: false,
    }),
  );
  const plans = LearningPlan.array().parse(
    await call("/knowledge/learning/plans"),
  );
  const plan = plans.find((p) => p.id === discovery.planId);
  assert.ok(plan);
  const intent = plan.intents.find((i) => i.topicIds.includes(id));
  assert.ok(intent);
  const objective = ObjectivePlan.parse(
    await call("/knowledge/learning/objective", {
      planId: plan.id,
      intentId: intent.id,
    }),
  );
  assert.equal(
    objective.planningState,
    "assessable",
    JSON.stringify(objective),
  );
  const facet = objective.facets.find((f) =>
    objective.sessionFacetIds.includes(f.id),
  );
  assert.ok(facet);
  const criterion = facet.criteria[0];
  assert.ok(criterion);
  const question: AssessmentQuestion = {
    id: "queue-check" + suffix,
    conceptId: id,
    prompt:
      "A worker processes a message but misses the acknowledgement deadline. What can happen?",
    options: [
      "The same message is delivered again",
      "The acknowledgement is automatically recorded",
    ],
    correctIndex: 0,
    explanation:
      "The acknowledgement deadline expires and the queue can deliver the same message again.",
    misconceptions: ["", "Processing equals acknowledgement"],
  };
  await call("/assessments/questions", question);
  const support: SupportRef = {
    documentId: doc.id,
    documentVersion: doc.version,
    field: "description",
    start: 0,
    end: description.length,
    exactText: description,
    criterionId: criterion.id,
  };
  const material = Material.parse({
    id: "queue-lesson" + suffix,
    revision: "v1",
    conceptId: id,
    outcome: facet.outcome,
    criterionIds: [criterion.id],
    planVersion: objective.planVersion,
    level: "introductory",
    requiredConceptIds: [],
    blocks: [
      { kind: "explanation", text: description, support: [support] },
      {
        kind: "example",
        text: "A worker misses the acknowledgement deadline. The queue can deliver the same message again.",
        support: [support],
      },
    ],
    checkId: question.id,
    answerSupport: [support],
    review: {
      version: "owner-review-1",
      reviewedAt: now,
      approved: true,
      mappings: [
        {
          criterionId: criterion.id,
          justification:
            "Expired acknowledgement deadline causes another delivery of the same message.",
        },
      ],
    },
  });
  await call("/learning/materials", material);
  const ranked = RankingResult.parse(
    await call("/research/rank", {
      mode: "mastery",
      maxRuns: 1,
      budget: {
        maxDocuments: 12,
        maxIterations: 5,
        maxTokens: 0,
        maxCostMicros: 0,
      },
    }),
  );
  const run = ranked.runs[0];
  assert.ok(run);
  const prefix = "/research/runs/" + run.id;
  await call(prefix + "/investigate", { useModel: false });
  await call(prefix + "/evidence", { useModel: false });
  await call(prefix + "/synthesis", { useModel: false });
  await call(prefix + "/gaps", { maxFollowups: 1 });
  await call("/research/curate", { runIds: [run.id], maxMinutes: 10 });
  const handoff = LessonHandoff.parse(
    await call(prefix + "/lesson-handoff", {}),
  );
  return {
    run,
    prefix,
    context,
    description,
    material,
    question,
    handoff,
    objective,
    importVersion,
  };
}
