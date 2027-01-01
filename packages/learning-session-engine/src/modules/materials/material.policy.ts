import type {
  Material,
  StoredMaterial,
  SupportRef,
} from "@baymax/contracts/learning-sessions";
import type {
  LearnerContext,
  AssessmentQuestion,
} from "@baymax/contracts/user-preference-engine";
import type { MaterialInspection } from "../../shared/unit.policy.ts";
import { key, normalize } from "../../shared/identity.policy.ts";

export const materialPolicyVersion = "reviewed-material-v1";
export const questionRevision = (question: AssessmentQuestion) =>
  key("question-revision", question);
export const supportKey = (ref: SupportRef) =>
  key("support", [
    ref.documentId,
    ref.documentVersion,
    ref.field,
    ref.start,
    ref.end,
    ref.exactText,
    ref.criterionId,
  ]);
export function permitted(context: LearnerContext, id: string) {
  const seen = new Set<string>();
  let next: string | undefined = id;
  while (next) {
    if (seen.has(next) || context.effective.exclusions.includes(next))
      return false;
    seen.add(next);
    const topic = context.topics.find((t) => t.id === next);
    if (!topic) return false;
    next = topic.parentId;
  }
  return true;
}
const stop = new Set([
  "a",
  "an",
  "the",
  "of",
  "of",
  "and",
  "or",
  "to",
  "is",
  "are",
  "in",
  "that",
  "this",
  "it",
  "can",
  "may",
  "will",
  "be",
  "with",
  "what",
  "when",
  "after",
  "if",
]);
function stems(text: string) {
  return new Set(
    normalize(text)
      .replace(/[^\p{L}\p{N} ]/gu, " ")
      .split(/\s+/)
      .filter((t) => t.length >= 3 && !stop.has(t))
      .map((t) => (t.length >= 6 ? t.slice(0, 5) : t.replace(/s$/, ""))),
  );
}
/** Conservative local cross-check of reviewer-attested answer wording;
 * never trusts a mismatched unrelated answer even if a span is valid. */
export function answerAnchored(
  question: AssessmentQuestion,
  refs: readonly SupportRef[],
) {
  const evidence = stems(refs.map((r) => r.exactText).join(" "));
  const shared = (value: string) => {
    const ts = stems(value);
    const matches = [...ts].filter((t) => evidence.has(t)).length;
    return matches >= Math.min(2, ts.size) && ts.size > 0;
  };
  const correct = question.options[question.correctIndex];
  return Boolean(
    correct &&
    shared(correct) &&
    shared(question.explanation) &&
    shared(question.prompt),
  );
}
export function materialError(
  ownerId: string,
  m: Material,
  inspection: MaterialInspection,
  at: string,
): string | undefined {
  const { context, plan, question, supports } = inspection;
  if (
    context.profile.userId !== ownerId ||
    plan.profileVersion !== context.profile.version ||
    plan.planVersion !== m.planVersion
  )
    return "Material is not bound to the current learner objective";
  if (
    !permitted(context, m.conceptId) ||
    context.topics.find((t) => t.id === m.conceptId)?.kind !== "concept" ||
    m.requiredConceptIds.some((id) => !permitted(context, id))
  )
    return "Material concept is unknown or excluded";
  if (question.id !== m.checkId || question.conceptId !== m.conceptId)
    return "Reviewed check does not match the canonical concept";
  if (
    Date.parse(m.review.reviewedAt) > Date.parse(at) ||
    Date.parse(at) - Date.parse(m.review.reviewedAt) > 90 * 86400000
  )
    return "Material review is future-dated or expired";
  if (plan.planningState !== "assessable")
    return "The learner objective must first be assessable";
  const criteria = plan.facets
    .filter((f) => plan.sessionFacetIds.includes(f.id))
    .flatMap((f) => f.criteria);
  if (m.criterionIds.some((id) => !criteria.some((c) => c.id === id)))
    return "Material references an unpromised criterion";
  const covered = plan.facets.filter((f) =>
    f.criteria.some((c) => m.criterionIds.includes(c.id)),
  );
  if (
    covered.some((f) =>
      f.criteria.some((c) => !m.criterionIds.includes(c.id)),
    ) ||
    normalize(m.outcome) !== normalize(covered.map((f) => f.outcome).join("; "))
  )
    return "Material promise must match complete approved facets";
  const confirmed = covered.flatMap((f) => f.confirmedPrerequisiteConceptIds);
  if (confirmed.some((id) => !m.requiredConceptIds.includes(id)))
    return "Material must preserve confirmed preparation";
  for (const block of m.blocks) {
    const terms = stems(block.text),
      sourceTerms = stems(block.support.map((r) => r.exactText).join(" "));
    const common = [...terms].filter((t) => sourceTerms.has(t)).length;
    if (!terms.size || common < Math.min(2, terms.size))
      return "Reviewed block is not anchored to its support spans";
  }
  const refs = [...m.blocks.flatMap((b) => b.support), ...m.answerSupport];
  for (const ref of refs) {
    const check = supports.find((s) => supportKey(s.ref) === supportKey(ref));
    if (
      !check ||
      check.document.version !== ref.documentVersion ||
      check.document.id !== ref.documentId ||
      (check.document.scope !== "public" &&
        check.document.scope !== "user:" + ownerId) ||
      check.document.content.discoveryOnly ||
      check.document.content.description?.slice(ref.start, ref.end) !==
        ref.exactText
    )
      return "Support is not an exact allowed current source span";
    if (
      !check.rule &&
      (!check.reviewedEligible ||
        !m.review.mappings.some((x) => x.criterionId === ref.criterionId))
    )
      return "Support does not establish the requested relationship or have an auditable reviewed mapping";
  }
  if (!answerAnchored(question, m.answerSupport))
    return "Question and approved answer explanation are not anchored to the reviewed evidence";
  if (
    m.criterionIds.some(
      (id) => !m.answerSupport.some((r) => r.criterionId === id),
    )
  )
    return "Answer check must support every material criterion";
  return undefined;
}
export function materialStillValid(
  stored: StoredMaterial,
  inspection: MaterialInspection,
  at: string,
) {
  return (
    !materialError(stored.ownerId, stored.material, inspection, at) &&
    questionRevision(inspection.question) === stored.questionRevision
  );
}
