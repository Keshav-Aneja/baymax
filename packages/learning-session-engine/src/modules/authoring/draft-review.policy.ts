import type {
  LessonDraft,
  LessonBlock,
} from "@baymax/contracts/learning-sessions/lesson-draft";
import type { ReviewedMaterialView } from "../../shared/unit.policy.ts";

function renderExact(block: LessonBlock): string {
  const prefix = block.title + "\n" + block.body;
  switch (block.kind) {
    case "explanation":
      return prefix;
    case "mechanism":
      return [
        prefix,
        ...block.steps.map((step) => step.label + ": " + step.detail),
      ].join("\n");
    case "worked-example":
      return [
        prefix,
        ...block.assumptions.map(
          (a) => a.label + ": " + a.value + " " + a.unit,
        ),
        ...block.calculations.map(
          (c) =>
            c.label +
            ": " +
            c.left +
            " " +
            c.operator +
            " " +
            c.right +
            " = " +
            c.result +
            " " +
            c.unit,
        ),
        ...block.matrixCalculations.map(
          (row) => row.label + ": " + JSON.stringify(row),
        ),
        ...block.reasoning.map(
          (row) =>
            row.label +
            ": " +
            row.input +
            " → " +
            row.transformation +
            " → " +
            row.output,
        ),
        block.interpretation,
        ...(block.whatIf
          ? [
              block.whatIf.label +
                ": input " +
                block.whatIf.min +
                "–" +
                block.whatIf.max +
                " " +
                block.whatIf.unit +
                ", step " +
                block.whatIf.step +
                ", initially " +
                block.whatIf.initial +
                "; output = input × " +
                block.whatIf.multiplier +
                " " +
                block.whatIf.resultUnit,
            ]
          : []),
      ].join("\n");
    case "lab":
      return [
        prefix,
        ...block.steps,
        block.expectedObservation,
        block.successCondition,
        ...(block.referenceMatrices
          ? [JSON.stringify(block.referenceMatrices)]
          : []),
        ...(block.code
          ? [block.code.language + ":\n" + block.code.source]
          : []),
      ].join("\n");
    case "reflection":
      return prefix + "\n" + block.question;
  }
}
export function exactReviewedTexts(draft: LessonDraft): string[] {
  return draft.blocks.map(renderExact);
}

function equivalentIds(a: readonly string[], b: readonly string[]) {
  return a.length === b.length && a.every((id) => b.includes(id));
}

/**
 * A candidate must not silently become an older, lossy material format.
 * The existing owner material/assessment authority must have separately
 * registered and revalidated the exact instructional text and answer.
 * An incompatible free-response/interactive draft stays a preview.
 */
export function linkedMaterialError(
  draft: LessonDraft,
  view: ReviewedMaterialView,
): string | undefined {
  const { material } = view.stored;
  const { question, supports, plan } = view.inspection;
  if (
    material.planVersion !== draft.session.objectiveRevision ||
    plan.planVersion !== draft.session.objectiveRevision
  )
    return "Candidate and authoritative material do not share the exact objective version.";
  if (
    material.outcome !== draft.promise ||
    !equivalentIds(
      material.criterionIds,
      draft.session.criteria.map((c) => c.id),
    )
  )
    return "Authoritative material does not carry the complete exact draft promise.";
  const rendered = exactReviewedTexts(draft);
  if (
    material.blocks.length !== rendered.length ||
    rendered.some((body, i) => material.blocks[i]?.text !== body)
  )
    return "Rich instructional draft has no exact approved text representation; do not silently truncate it.";
  if (
    question.id !== material.checkId ||
    question.prompt !== draft.check.prompt ||
    question.options[question.correctIndex] !== draft.check.answer ||
    question.explanation !== draft.check.gradingRubric.join("\n")
  )
    return "Existing registered assessment does not preserve the exact draft question, answer and rubric.";
  for (const block of draft.blocks) {
    const index = draft.blocks.indexOf(block);
    const materialBlock = material.blocks[index];
    if (!materialBlock) return "Missing material block.";
    for (const id of block.sourceIds) {
      const evidence = draft.evidence.find((e) => e.id === id);
      if (
        !evidence ||
        !supports.some(
          (s) =>
            materialBlock.support.some(
              (ref) =>
                ref.documentId === s.ref.documentId &&
                ref.documentVersion === s.ref.documentVersion &&
                ref.start === s.ref.start &&
                ref.end === s.ref.end &&
                ref.exactText === s.ref.exactText &&
                ref.criterionId === s.ref.criterionId,
            ) &&
            s.document.content.canonicalUrl === evidence.url &&
            s.document.version === evidence.version &&
            evidence.excerpt.includes(s.ref.exactText),
        )
      )
        return "A draft source lacks an exact current, scoped support span in the approved material.";
    }
  }
  for (const id of draft.check.sourceIds) {
    const evidence = draft.evidence.find((e) => e.id === id);
    if (
      !evidence ||
      !supports.some(
        (s) =>
          material.answerSupport.some(
            (ref) =>
              ref.documentId === s.ref.documentId &&
              ref.documentVersion === s.ref.documentVersion &&
              ref.start === s.ref.start &&
              ref.end === s.ref.end &&
              ref.exactText === s.ref.exactText &&
              ref.criterionId === s.ref.criterionId,
          ) &&
          s.document.content.canonicalUrl === evidence.url &&
          s.document.version === evidence.version &&
          evidence.excerpt.includes(s.ref.exactText),
      )
    )
      return "Assessment support does not pin the exact current draft evidence.";
  }
  return undefined;
}
