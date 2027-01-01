import type {
  ResearchBrief,
  ResearchPlan,
  ResearchRun,
} from "@baymax/contracts/research-curation";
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
