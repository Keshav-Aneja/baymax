import { z } from "zod";
import {
  CurriculumBacklogItem,
  CurriculumMilestone,
  CurriculumOutcome,
  CurriculumStudyDay,
  CurriculumLearningUnit,
  learningUnitActivities,
  curriculumUnitPlanIssues,
  StructuredCurriculumProposal,
} from "@baymax/contracts/knowledge-opportunities/curriculum";

const text = (max: number) => z.string().trim().min(1).max(max);
const week = z.number().int().min(1).max(52);
const pace = {
  weeks: z.number().int().min(1).max(52),
  studyDays: z.number().int().min(1).max(7),
  minutesPerDay: z.number().int().min(15).max(180),
};
export const ModelOutline = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("draft"),
      finishLine: text(500),
      assumptions: text(300).array().max(20),
      weeks: z
        .object({ week, title: text(160), artifact: text(500) })
        .strict()
        .array()
        .min(1)
        .max(52),
      outcomes: CurriculumOutcome.extend({ week }).array().min(1).max(208),
      backlog: CurriculumBacklogItem.array().max(30),
    })
    .strict(),
  z
    .object({
      kind: z.literal("clarification"),
      questions: text(300).array().min(1).max(5),
    })
    .strict(),
  z
    .object({
      kind: z.literal("capacity-conflict"),
      reason: text(500),
      alternatives: z
        .object({ finishLine: text(500), ...pace })
        .strict()
        .array()
        .min(1)
        .max(4),
      backlog: CurriculumBacklogItem.array().min(1).max(30),
    })
    .strict(),
]);

type Skeleton = Extract<z.infer<typeof ModelOutline>, { kind: "draft" }>;
// New planner emits units only; the legacy activity view is deterministic, not a second model budget.
const ModelStudyDay = CurriculumStudyDay.omit({ activities: true }).extend({
  learningUnits: CurriculumLearningUnit.array().min(3).max(6),
});
export const ModelWeek = z
  .object({ studyDays: ModelStudyDay.array().min(1).max(7) })
  .strict();
const projectDays = (days: z.infer<typeof ModelWeek>["studyDays"]) =>
  days.map((day) =>
    CurriculumStudyDay.parse({
      ...day,
      activities: learningUnitActivities(day.learningUnits),
    }),
  );

export function groupOutline(skeleton: Skeleton) {
  const weekNumbers = new Set(skeleton.weeks.map((item) => item.week));
  if (
    weekNumbers.size !== skeleton.weeks.length ||
    skeleton.outcomes.some((outcome) => !weekNumbers.has(outcome.week))
  )
    throw Error("Outcome refers to an unknown or duplicate week");
  return {
    finishLine: skeleton.finishLine,
    assumptions: skeleton.assumptions,
    milestones: skeleton.weeks.map((item) =>
      CurriculumMilestone.parse({
        ...item,
        outcomes: skeleton.outcomes
          .filter((outcome) => outcome.week === item.week)
          .map((outcome) =>
            CurriculumOutcome.parse({
              id: outcome.id,
              title: outcome.title,
              completionCriterion: outcome.completionCriterion,
              priority: outcome.priority,
              prerequisiteIds: outcome.prerequisiteIds,
              estimatedMinutes: outcome.estimatedMinutes,
            }),
          ),
      }),
    ),
    backlog: skeleton.backlog,
  };
}
export function combineWeek(
  outline: ReturnType<typeof groupOutline>,
  days: z.infer<typeof ModelWeek>,
) {
  return StructuredCurriculumProposal.parse({
    kind: "draft",
    outline: { ...outline, studyDays: projectDays(days.studyDays) },
  });
}

// Stage-local validation gives the model precise correction feedback before
// spending another call on a dependent stage. The domain validates the complete
// canonical outline independently before persisting any draft.
export function outlineSchema(request: {
  weeks: number;
  studyDays: number;
  minutesPerDay: number;
}) {
  const maximum = request.studyDays * request.minutesPerDay;
  return ModelOutline.superRefine((proposal, ctx) => {
    if (proposal.kind !== "draft") return;
    const issue = (message: string) =>
      ctx.addIssue({ code: "custom", message });
    if (
      proposal.weeks.length !== request.weeks ||
      proposal.weeks.some((entry, index) => entry.week !== index + 1)
    )
      issue("Return exactly " + request.weeks + " consecutive week entries");
    const ids = new Set<string>();
    const weeks = new Set(proposal.weeks.map((w) => w.week));
    for (const outcome of proposal.outcomes) {
      if (ids.has(outcome.id)) issue("Outcome IDs must be unique");
      if (!weeks.has(outcome.week))
        issue("Each outcome must refer to a listed week");
      if (outcome.prerequisiteIds.some((id) => !ids.has(id)))
        issue("Prerequisites must be listed before dependent outcomes");
      ids.add(outcome.id);
    }
    for (const week of proposal.weeks) {
      const children = proposal.outcomes.filter((o) => o.week === week.week);
      if (!children.length)
        issue("Week " + week.week + " must have at least one outcome");
      const minutes = children.reduce((n, o) => n + o.estimatedMinutes, 0);
      if (minutes > maximum)
        issue(
          "Week " +
            week.week +
            " outcome estimates total " +
            minutes +
            " minutes, exceeding the " +
            maximum +
            "-minute budget. Narrow or defer scope rather than arbitrarily reducing estimates.",
        );
    }
  });
}
export function weekSchema(
  request: { studyDays: number; minutesPerDay: number },
  firstWeek: z.infer<typeof CurriculumMilestone>,
) {
  const ids = new Set(firstWeek.outcomes.map((o) => o.id));
  return ModelWeek.superRefine((value, ctx) => {
    const issue = (message: string) =>
      ctx.addIssue({ code: "custom", message });
    const days = projectDays(value.studyDays);
    for (const problem of curriculumUnitPlanIssues(
      days,
      request.minutesPerDay,
      true,
    ))
      issue(problem);
    const used = new Set<string>();
    if (value.studyDays.length !== request.studyDays)
      issue("Return exactly " + request.studyDays + " study days");
    for (const [index, day] of days.entries()) {
      if (day.day !== index + 1 || day.ordinal !== index + 1)
        issue("Study days must be consecutive and ordered");
      if (day.outcomeIds.some((id) => !ids.has(id)))
        issue(
          "Study day " +
            day.day +
            " references an outcome not in the supplied first week",
        );
      day.outcomeIds.forEach((id) => used.add(id));
      if (
        day.activities.reduce((total, a) => total + a.minutes, 0) >
        request.minutesPerDay
      )
        issue(
          "Study day " +
            day.day +
            " exceeds the " +
            request.minutesPerDay +
            "-minute budget",
        );
      if (
        !day.activities.some((a) => a.kind === "practice") ||
        !day.activities.some((a) => a.kind === "check") ||
        !day.activities.some((a) => a.kind === "concept" || a.kind === "review")
      )
        issue("Every day requires concept/review, practice, and check");
    }
    const missing = [...ids].filter((id) => !used.has(id));
    if (missing.length)
      issue(
        "Account for every first-week outcome in the daily plan; missing exact IDs: " +
          missing.join(", "),
      );
  });
}
