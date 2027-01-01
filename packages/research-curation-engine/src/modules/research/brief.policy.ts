import type {
  ResearchBrief,
  ResearchPlan,
  ResearchRun,
} from "@baymax/contracts/research-curation";
import type {
  ObjectivePlan,
  SearchGroup,
} from "@baymax/contracts/knowledge-opportunities";
import type { LearnerContext } from "@baymax/contracts/user-preference-engine";

export function validPlan(plan: ResearchPlan): boolean {
  const ids = new Set(plan.questions.map((question) => question.id));
  if (
    ids.size !== plan.questions.length ||
    plan.questions.some((question) =>
      question.dependsOn.some((id) => !ids.has(id)),
    )
  )
    return false;
  const complete = new Set<string>();
  while (complete.size < ids.size) {
    const available = plan.questions.filter(
      (question) =>
        !complete.has(question.id) &&
        question.dependsOn.every((id) => complete.has(id)),
    );
    if (!available.length) return false;
    for (const question of available) complete.add(question.id);
  }
  return true;
}
export function buildBrief(
  run: ResearchRun,
  context: LearnerContext,
  at: string,
): ResearchBrief {
  const goals = context.effective.goals.filter(
    (goal) =>
      goal.status === "active" &&
      run.opportunity.topicIds.includes(goal.topicId),
  );
  const objective = (
    goals.map((goal) => goal.objective).join("; ") || run.opportunity.title
  ).slice(0, 1500);
  const topics = context.topics.filter((topic) =>
    run.opportunity.topicIds.includes(topic.id),
  );
  const query = (
    topics.map((topic) => topic.label).join(" ") || objective
  ).slice(0, 300);
  const plan: ResearchPlan = {
    questions: [
      {
        id: "mechanism",
        question: (
          "What is the mechanism and relevant context for " +
          objective +
          "?"
        ).slice(0, 500),
        query,
        dependsOn: [],
      },
      {
        id: "evidence",
        question: (
          "What source evidence or limitations exist for " +
          objective +
          "?"
        ).slice(0, 500),
        query: (query + " evidence evaluation").slice(0, 300),
        dependsOn: [],
      },
      {
        id: "tradeoffs",
        question: (
          "Under what conditions does " +
          objective +
          " apply, and what remains uncertain?"
        ).slice(0, 500),
        query: (query + " tradeoffs limitations").slice(0, 300),
        dependsOn: ["mechanism", "evidence"],
      },
    ],
    completionCriteria: [
      "Collect visible source versions for each feasible question",
      "Preserve unanswered questions and limitations; retrieval alone is not verified evidence",
    ],
  };
  return {
    userId: run.userId,
    runId: run.id,
    opportunityId: run.opportunity.id,
    profileVersion: run.profileVersion,
    objective,
    knownConceptIds: context.effective.knowledge
      .filter((state) => state.level === "mastered")
      .map((state) => state.conceptId),
    targetConceptIds: run.opportunity.topicIds,
    preferredSourceTypes: ["research_paper", "article"],
    depth: run.depth,
    budget: run.budget,
    plan,
    planner: "deterministic",
    createdAt: at,
  };
}

/** Every group is pinned to its original criterion IDs. The display question
 * is bounded, but completion checks use the entire private group. */
export function targetedBrief(
  run: ResearchRun,
  context: LearnerContext,
  at: string,
  objective: ObjectivePlan,
  groups: readonly SearchGroup[],
): ResearchBrief {
  const base = buildBrief(run, context, at);
  if (!groups.length) return base;
  const criteria = objective.facets.flatMap((f) => f.criteria);
  const parent = objective.clauses.map((c) => c.text).join("; ");
  const specific = groups.map((g) => ({
    id: g.id,
    question:
      criteria.find((c) => g.criterionIds.includes(c.id))?.requirement ??
      "Find evidence for the pinned criterion",
    query: g.primary,
    dependsOn: g.dependsOn,
  }));
  // Preserve the 02 initial allowance as a bounded context control when a
  // scoped session has only one or two groups. These context lookups are
  // not additional learner promises, and never close a criterion by themselves.
  const contextQuestions = base.plan.questions
    .filter(
      (q) =>
        q.dependsOn.length === 0 && !specific.some((g) => g.query === q.query),
    )
    .slice(0, Math.max(1, 3 - specific.length));
  return {
    ...base,
    objective: parent.length <= 1500 ? parent : base.objective,
    targetConceptIds: [
      ...new Set([
        ...base.targetConceptIds,
        ...objective.facets.flatMap((f) => f.targetConceptIds),
      ]),
    ],
    plan: {
      questions:
        specific.length >= 3
          ? [
              ...specific.slice(0, 1),
              ...contextQuestions,
              ...specific.slice(1),
            ].slice(0, 8)
          : [...specific, ...contextQuestions],
      completionCriteria:
        objective.planningState === "needs-clarification"
          ? [
              "Provisional local discovery only; preserve unresolved learner scope.",
            ]
          : groups.map(
              (g) =>
                "Satisfy the original required criteria of " +
                g.id +
                " using admissible evidence; preserve missing answers.",
            ),
    },
  };
}
