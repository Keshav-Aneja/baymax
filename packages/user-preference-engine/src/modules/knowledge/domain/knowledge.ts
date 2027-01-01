import type {
  AssessmentQuestion,
  IntelligenceEvent,
  KnowledgeState,
  LearnerProfile,
} from "@baymax/contracts/user-preference-engine";
type Answer = Extract<IntelligenceEvent, { type: "assessment.answered" }>;
export type GradedAnswer = {
  event: Answer;
  question: AssessmentQuestion;
  recordedAt: string;
};
const day = 86400000;
export const grade = (question: AssessmentQuestion, choiceIndex: number) => ({
  correct: choiceIndex === question.correctIndex,
  explanation: question.explanation,
  misconception:
    choiceIndex === question.correctIndex
      ? null
      : question.misconceptions[choiceIndex] || null,
});
export class KnowledgeEvaluator {
  evaluate(records: GradedAnswer[]): KnowledgeState[] {
    const groups = new Map<string, GradedAnswer[]>();
    for (const record of records) {
      const id = record.question.conceptId;
      const group = groups.get(id) || [];
      group.push(record);
      groups.set(id, group);
    }
    return [...groups]
      .map(([conceptId, all]) => {
        const latest = new Map<string, GradedAnswer>(),
          seen = new Map<string, GradedAnswer>();
        const misconceptions = new Map<
          string,
          { label: string; evidenceIds: string[]; active: boolean }
        >();
        let recallAttempts = 0,
          recallCorrect = 0;
        for (const r of all) {
          const previous = seen.get(r.question.id);
          if (
            previous &&
            Date.parse(r.recordedAt) - Date.parse(previous.recordedAt) >= day
          ) {
            recallAttempts++;
            if (r.event.choiceIndex === r.question.correctIndex)
              recallCorrect++;
          }
          seen.set(r.question.id, r);
          latest.set(r.question.id, r);
          const g = grade(r.question, r.event.choiceIndex);
          if (g.misconception) {
            const entry = misconceptions.get(g.misconception) || {
              label: g.misconception,
              evidenceIds: [],
              active: true,
            };
            entry.evidenceIds.push(r.event.id);
            misconceptions.set(g.misconception, entry);
          }
        }
        // A misconception remains active until subsequent correct answers resolve every affected latest question.
        const active = new Set(
          [...latest.values()]
            .map((r) => grade(r.question, r.event.choiceIndex).misconception)
            .filter(Boolean),
        );
        for (const entry of misconceptions.values())
          entry.active = active.has(entry.label);
        const samples = [...latest.values()],
          distinctQuestions = samples.length;
        const score =
          samples.filter((r) => r.event.choiceIndex === r.question.correctIndex)
            .length / distinctQuestions;
        const confidence = Math.min(1, distinctQuestions / 5);
        const level: KnowledgeState["level"] =
          distinctQuestions >= 3 && score >= 0.85 && recallCorrect > 0
            ? "mastered"
            : distinctQuestions >= 2 && score >= 0.7
              ? "familiar"
              : "developing";
        const last = all.at(-1);
        if (last === undefined)
          throw new Error("Knowledge group must contain a graded answer");
        const days = level === "mastered" ? 7 : level === "familiar" ? 3 : 1;
        return {
          conceptId,
          level,
          score,
          confidence,
          distinctQuestions,
          attempts: all.length,
          recall: { attempts: recallAttempts, correct: recallCorrect },
          misconceptions: [...misconceptions.values()],
          evidenceIds: all.map((r) => r.event.id),
          updatedAt: last.recordedAt,
          nextReviewAt: new Date(
            Date.parse(last.recordedAt) + day * days,
          ).toISOString(),
        };
      })
      .sort((a, b) => a.conceptId.localeCompare(b.conceptId));
  }
}
export function knowledgeGaps(
  profile: LearnerProfile,
  activeConceptIds: string[],
  at: string,
) {
  const ids = new Set([
    ...activeConceptIds,
    ...profile.knowledge.map((k) => k.conceptId),
  ]);
  return [...ids].flatMap((conceptId) => {
    const k = profile.knowledge.find((x) => x.conceptId === conceptId);
    const result: Array<{
      conceptId: string;
      reason:
        "unassessed" | "developing" | "recall-due" | "review-misconception";
      evidenceIds: string[];
    }> = [];
    if (!k)
      return [{ conceptId, reason: "unassessed" as const, evidenceIds: [] }];
    if (k.level === "developing")
      result.push({
        conceptId,
        reason: "developing",
        evidenceIds: k.evidenceIds,
      });
    if (k.misconceptions.some((m) => m.active))
      result.push({
        conceptId,
        reason: "review-misconception",
        evidenceIds: k.misconceptions
          .filter((m) => m.active)
          .flatMap((m) => m.evidenceIds),
      });
    if (Date.parse(k.nextReviewAt) <= Date.parse(at))
      result.push({
        conceptId,
        reason: "recall-due",
        evidenceIds: k.evidenceIds,
      });
    return result;
  });
}
