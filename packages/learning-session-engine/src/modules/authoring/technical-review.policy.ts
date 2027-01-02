import type {
  LessonDraft,
  LessonDraftContent,
  TechnicalAuditField,
  LessonFinding,
  LessonTechnicalCritique,
  LessonTechnicalReview,
} from "@baymax/contracts/learning-sessions/lesson-draft";

type AuditKey = { blockId: string; field: TechnicalAuditField };
/** Exact nonempty material field groups; bounded by the lesson block schema. */
export function technicalCoverageKeys(draft: LessonDraftContent): AuditKey[] {
  const keys: AuditKey[] = [{ blockId: "lesson", field: "promise" }];
  const add = (blockId: string, ...fields: TechnicalAuditField[]) =>
    keys.push(...fields.map((field) => ({ blockId, field })));
  for (const block of draft.blocks) {
    add(block.id, "titleBody");
    switch (block.kind) {
      case "explanation":
        break;
      case "mechanism":
        add(block.id, "steps");
        break;
      case "worked-example":
        add(block.id, "assumptions", "interpretation");
        if (block.calculations.length) add(block.id, "calculations");
        if (block.matrixCalculations.length)
          add(block.id, "matrixCalculations");
        if (block.reasoning.length) add(block.id, "reasoning");
        if (block.whatIf) add(block.id, "whatIf");
        break;
      case "lab":
        add(block.id, "labSteps", "expectedObservation", "successCondition");
        if (block.code) add(block.id, "code");
        if (block.referenceMatrices) add(block.id, "referenceMatrices");
        break;
      case "reflection":
        add(block.id, "reflectionQuestion");
        break;
    }
  }
  add("check", "checkPrompt", "checkAnswer", "checkRubric");
  return keys;
}

export function technicalFindings(
  review: LessonTechnicalReview,
): LessonFinding[] {
  return [
    ...review.findings.map(
      ({ severity, kind, criterionId, blockId, reason, repair }) => ({
        severity,
        kind,
        criterionId,
        blockId,
        reason,
        repair,
      }),
    ),
    ...review.validationFindings,
  ];
}

/** Exact proof binding, not a vote and not independent code execution. */
export function bindTechnicalReview(
  draft: LessonDraft,
  critique: LessonTechnicalCritique,
): LessonTechnicalReview {
  const validationFindings: LessonFinding[] = [];
  const sourceMap = new Map(draft.evidence.map((e) => [e.id, e.excerpt]));
  const criteria = new Set(draft.session.criteria.map((c) => c.id));
  const blocks = new Set([...draft.blocks.map((b) => b.id), "check"]);
  const invalid = (reason: string) => {
    validationFindings.push({
      severity: "blocker",
      kind: "format",
      criterionId: null,
      blockId: null,
      reason,
      repair:
        "Return exact authorized excerpt quotes and bind findings to existing draft locations.",
    });
  };
  for (const item of [
    ...critique.findings,
    ...critique.verifiedClaims,
    ...critique.coverage,
  ]) {
    for (const quote of item.evidence) {
      const excerpt = sourceMap.get(quote.sourceId);
      if (!excerpt || !quote.excerpt.trim() || !excerpt.includes(quote.excerpt))
        invalid(
          "Technical verifier returned a quote not present verbatim in its authorized evidence.",
        );
    }
  }
  const expectedKeys = technicalCoverageKeys(draft);
  const keyFor = ({ blockId, field }: AuditKey) => blockId + ":" + field;
  const expected = new Set(expectedKeys.map(keyFor));
  const visited = new Set<string>();
  for (const coverage of critique.coverage) {
    const key = keyFor(coverage);
    if (!expected.has(key) || visited.has(key))
      invalid(
        "Technical verifier returned a duplicate or unknown audit field.",
      );
    visited.add(key);
    if (
      (coverage.classification === "verified" ||
        coverage.classification === "contradicted") &&
      !coverage.evidence.length
    )
      invalid(
        "Verified or contradicted technical audit field lacks an exact evidence quote.",
      );
    if (
      (coverage.classification === "unknown" ||
        coverage.classification === "contradicted") &&
      !critique.findings.some(
        (finding) =>
          (finding.blockId === coverage.blockId ||
            (coverage.blockId === "lesson" && finding.blockId === null)) &&
          (coverage.classification !== "contradicted" ||
            finding.severity !== "minor"),
      )
    )
      invalid(
        "Unknown or contradicted technical audit field lacks an actionable scoped finding.",
      );
    if (
      coverage.classification === "non-claim" &&
      ["code", "interpretation", "expectedObservation", "checkAnswer"].includes(
        coverage.field,
      )
    )
      invalid(
        "Material technical field cannot be silently classified as non-claim; use verified, illustrative, unknown or contradicted.",
      );
  }
  const omitted = expectedKeys
    .filter((key) => !visited.has(keyFor(key)))
    .map(keyFor);
  if (omitted.length)
    invalid(
      "Technical verifier omitted required material audit fields: " +
        omitted.join(", ").slice(0, 850),
    );
  if (
    critique.findings.some(
      (f) =>
        (f.criterionId !== null && !criteria.has(f.criterionId)) ||
        (f.blockId !== null && !blocks.has(f.blockId)),
    )
  )
    invalid(
      "Technical verifier returned an unknown criterion or block location.",
    );
  if (critique.verdict === "pass" && !critique.verifiedClaims.length)
    invalid(
      "Technical verifier passed without any exact source-backed checked claims.",
    );
  if (critique.verdict === "revise" && !critique.findings.length)
    invalid(
      "Technical verifier requested revision without an actionable finding.",
    );
  return {
    ...critique,
    verdict:
      critique.verdict === "revise" ||
      validationFindings.length ||
      critique.findings.some((f) => f.severity !== "minor")
        ? "revise"
        : "pass",
    revision: draft.revision,
    reviewPolicy: "lesson-technical-v1",
    validationFindings: validationFindings.slice(0, 20),
  };
}
