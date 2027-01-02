import {
  LessonAuthoringInput,
  LessonDraftContent,
  LessonCritique,
  LessonPublicView,
  type LessonDraft,
  type LessonFinding,
  type LessonAuthoringResult,
  type LessonReview,
} from "@baymax/contracts/learning-sessions/lesson-draft";
import { key } from "../../shared/identity.policy.ts";
import { bindTechnicalReview } from "./technical-review.policy.ts";
import {
  matrixCalculationError,
  matrixReferenceArtifact,
} from "./matrix.policy.ts";

// The mechanism parent reference list is a redundant aggregate of its
// recognized nested step citations. Canonicalize only exact IDs from the
// current authorized packet, never remove unknown refs or exceed the cap.
export function canonicalizeMechanismSources(
  input: Pick<LessonAuthoringInput, "evidence">,
  content: LessonDraftContent,
): LessonDraftContent {
  const authorized = new Set(input.evidence.map((e) => e.id));
  return {
    ...content,
    blocks: content.blocks.map((block) => {
      if (block.kind !== "mechanism") return block;
      const refs = [
        ...new Set([
          ...block.sourceIds,
          ...block.steps.flatMap((step) => step.sourceIds),
        ]),
      ];
      if (
        refs.length > 12 ||
        refs.some((id) => !authorized.has(id)) ||
        refs.length === block.sourceIds.length
      )
        return block;
      return { ...block, sourceIds: refs };
    }),
  };
}

// A failure here is an actionable deterministic finding, not a semantic quality score.
export function bindDraft(
  input: LessonAuthoringInput,
  content: LessonDraftContent,
): LessonDraft {
  const session = input.session;
  return {
    ...content,
    revision: key("lesson", {
      goal: input.goal,
      learnerContext: input.learnerContext,
      session,
      environment: input.environment,
      authoringPolicy: "lesson-author-v2",
      evidence: input.evidence,
      content,
    }),
    session,
    evidence: input.evidence,
    authoringPolicy: "lesson-author-v2",
  };
}

export function inspectDraft(draft: LessonDraft): LessonFinding[] {
  const findings: LessonFinding[] = [];
  function issue(
    kind: LessonFinding["kind"],
    reason: string,
    repair: string,
    blockId: string | null = null,
    criterionId: string | null = null,
  ) {
    findings.push({
      severity: "blocker",
      kind,
      reason,
      repair,
      blockId,
      criterionId,
    });
  }
  const criterionIds = new Set(draft.session.criteria.map((c) => c.id));
  const sourceIds = new Set(draft.evidence.map((e) => e.id));
  const blockIds = new Set<string>();
  const taught = new Set<string>();
  const supported = new Set<string>();
  function checkReferences(
    ids: readonly string[],
    validIds: Set<string>,
    type: "source" | "criterion",
    blockId: string | null,
  ) {
    for (const id of ids) {
      if (!validIds.has(id))
        issue(
          type === "source" ? "unsupported-fact" : "missing-mechanism",
          `Unknown ${type} reference: ${id}`,
          `Use only ${type} identifiers from the input packet.`,
          blockId,
        );
    }
  }
  if (
    draft.blocks.reduce((sum, b) => sum + b.minutes, draft.check.minutes) >
    draft.session.minutes
  )
    issue(
      "time",
      "Estimated teaching and check exceed session budget.",
      "Reduce or split content and recompute the sum of block and check minutes.",
    );
  if (!draft.blocks.some((b) => b.kind === "explanation"))
    issue(
      "format",
      "No clear conceptual explanation.",
      "Introduce the concept, why it matters and unfamiliar terms before using them.",
    );
  if (!draft.blocks.some((b) => b.kind === "mechanism"))
    issue(
      "missing-mechanism",
      "No ordered mechanism.",
      "Show the sequence of operations and dependencies in a mechanism block.",
    );
  if (!draft.blocks.some((b) => b.kind === "lab"))
    issue(
      "check-validity",
      "No required practical learning task.",
      "Add a required hands-on or diagnostic lab with a verifiable success condition.",
    );
  for (const block of draft.blocks) {
    if (blockIds.has(block.id))
      issue(
        "format",
        "Duplicate block identifier.",
        "Assign a stable unique identifier per block.",
        block.id,
      );
    blockIds.add(block.id);
    checkReferences(block.sourceIds, sourceIds, "source", block.id);
    checkReferences(block.criterionIds, criterionIds, "criterion", block.id);
    if (
      block.kind === "explanation" ||
      block.kind === "mechanism" ||
      block.kind === "worked-example" ||
      block.kind === "lab"
    ) {
      for (const id of block.criterionIds) {
        taught.add(id);
        if (block.sourceIds.every((s) => sourceIds.has(s))) supported.add(id);
      }
    }
    if (block.kind === "mechanism") {
      for (const step of block.steps) {
        checkReferences(step.sourceIds, sourceIds, "source", block.id);
        if (step.sourceIds.some((id) => !block.sourceIds.includes(id)))
          issue(
            "unsupported-fact",
            "Mechanism step cites a source outside the block's references.",
            "Include each step source in the mechanism block's references.",
            block.id,
          );
      }
    }
    if (block.kind === "lab") {
      // New compact units explicitly separate conceptual worksheets from
      // empirical runtime practice. A text diagnostic may inspect an existing
      // observation but never instruct a new install/download/benchmark.
      if (
        draft.authoringPolicy === "lesson-author-v2" &&
        draft.session.unitId
      ) {
        const nonExecution = draft.session.unitKind !== "practice";
        if (!block.activityMode)
          issue(
            "format",
            "Compact unit lab lacks an explicit activity mode.",
            "Use worksheet, diagnostic, or execute-or-observe as appropriate to the confirmed unit kind.",
            block.id,
          );
        if (nonExecution && block.activityMode === "execute-or-observe")
          issue(
            "wrong-level",
            "Concept, review or check unit requests a fresh execution activity.",
            "Use a bounded worksheet or diagnostic of existing observations, not new setup/run.",
            block.id,
          );
        const executableCode = block.code && block.code.language !== "text";
        const executionInstruction =
          /\b(?:you (?:will|must|should|need to)|now|then)\s+(?:install|download|compile|build|run|execute|launch|start)\b/i.test(
            block.body,
          ) ||
          block.steps.some(
            (step) =>
              /^\s*(?:\d+[.)]\s*)?(?:install|download|compile|build|execute|launch|start|run)\b/i.test(
                step,
              ) &&
              !/^\s*(?:\d+[.)]\s*)?run (?:through|your reasoning)/i.test(step),
          );
        if (
          (nonExecution ||
            (block.activityMode &&
              block.activityMode !== "execute-or-observe")) &&
          (executableCode || executionInstruction)
        )
          issue(
            "wrong-level",
            "Non-execution lab contains executable code or instructions for a new runtime action.",
            "Replace with worksheet/diagnostic based on given or previously observed data; move new install, download, compile, run or benchmark into its confirmed practice unit.",
            block.id,
          );
      }

      if (block.referenceMatrices) {
        const expected = matrixReferenceArtifact(draft.blocks, block);
        const rows = block.referenceMatrices.rows;
        if (
          !expected ||
          JSON.stringify(expected) !==
            JSON.stringify(block.referenceMatrices) ||
          new Set(rows.map((row) => `${row.blockId}:${row.stepId}`)).size !==
            rows.length
        )
          issue(
            "arithmetic",
            "Lab matrix reference data does not match the immutable prior canonical worked example.",
            "Use the server-derived exact current matrix artifact.",
            block.id,
          );
      }
      // Reference JSON is generated by the server. A positional row selector
      // can silently verify the wrong tensor when a worked example gains a
      // transpose/projection step (observed in an actual live unit).
      const code = block.code?.source;
      if (code && /reference\.json/i.test(code)) {
        if (!block.referenceMatrices)
          issue(
            "preparation",
            "Lab code reads reference.json but no immutable matrix reference is available.",
            "Provide a canonical worked matrix example covering this lab, then copy its reference artifact.",
            block.id,
          );
        if (/\[\s*['"]rows['"]\s*\]\s*\[\s*\d+\s*\]/.test(code))
          issue(
            "arithmetic",
            "Lab selects a matrix reference by positional row index, which can compare the wrong tensor.",
            "Map reference rows by stable stepId and compare the matching computed tensor.",
            block.id,
          );
        const compareEvery = draft.session.criteria.some(
          (criterion) =>
            block.criterionIds.includes(criterion.id) &&
            /\b(?:every|all) (?:named |intermediate |computed )?(?:matrix|matrices|tensor|tensors|step|steps)\b/i.test(
              criterion.description,
            ),
        );
        const rows = block.referenceMatrices?.rows ?? [];
        if (
          compareEvery &&
          rows.length &&
          rows.some(
            ({ stepId }) =>
              !code.includes(`"${stepId}"`) && !code.includes(`'${stepId}'`),
          )
        )
          issue(
            "check-validity",
            "Lab must compare every matrix but does not explicitly map all immutable reference step IDs.",
            "Use explicit stepId-to-computed-tensor mapping for every reference row, then assert each with the criterion tolerance.",
            block.id,
          );
      }
      // A reference to displayed code must be fulfilled. An implementation
      // criterion (rather than a purely conceptual exercise) requires an
      // actual learner-visible code artifact; never execute generated code.
      const declaresCode =
        /\b(?:code|script|program) (?:below|above|follows)\b/i.test(
          [block.body, ...block.steps].join(" "),
        );
      const codeCriterion = draft.session.criteria.find(
        (criterion) =>
          block.criterionIds.includes(criterion.id) &&
          /\b(?:code (?:computes|implements|produces|writes)|(?:write|implement|run|create|build|execute) (?:a |an |the )?(?:runnable |working |minimal |python )?(?:script|program|code|implementation))\b/i.test(
            criterion.description,
          ),
      );
      if (!block.code && (declaresCode || codeCriterion))
        issue(
          "preparation",
          "Lab refers to or requires code but has no displayed code artifact.",
          "Include complete minimal runnable code, explicit setup, expected output and success condition; do not claim actual execution.",
          block.id,
          codeCriterion?.id ?? null,
        );
    }
    if (block.kind === "worked-example") {
      for (const calc of block.calculations) {
        const expected = calculate(calc.left, calc.operator, calc.right);
        if (expected === undefined || !close(expected, calc.result))
          issue(
            "arithmetic",
            `Calculated step '${calc.label}' does not follow its operands.`,
            "Recompute from labeled assumptions; use correct units.",
            block.id,
          );
      }
      const priorMatrices = new Map<string, (number | null)[][]>();
      for (const calc of block.matrixCalculations) {
        const refs = calc.inputRefs;
        if (refs) {
          for (const [operand, previousId] of Object.entries(refs)) {
            const actual =
              operand === "left" &&
              (calc.operation === "matmul" || calc.operation === "add")
                ? calc.left
                : operand === "right" &&
                    (calc.operation === "matmul" || calc.operation === "add")
                  ? calc.right
                  : operand === "matrix" &&
                      (calc.operation === "scale" ||
                        calc.operation === "add-row-bias" ||
                        calc.operation === "mask" ||
                        calc.operation === "transpose")
                    ? calc.matrix
                    : operand === "logits" && calc.operation === "row-softmax"
                      ? calc.logits
                      : undefined;
            const expected = previousId
              ? priorMatrices.get(previousId)
              : undefined;
            if (
              !expected ||
              JSON.stringify(actual) !== JSON.stringify(expected)
            )
              issue(
                "arithmetic",
                `Matrix step '${calc.label}' does not use its referenced prior result.`,
                "Reference only an earlier matrix step, using its exact canonical result.",
                block.id,
              );
          }
        }
        if (calc.stepId) {
          if (priorMatrices.has(calc.stepId))
            issue(
              "format",
              "Duplicate matrix step identifier.",
              "Give every linked matrix row a unique stepId.",
              block.id,
            );
          priorMatrices.set(calc.stepId, calc.result);
        }
        const error = matrixCalculationError(calc);
        if (error)
          issue(
            "arithmetic",
            `Matrix step '${calc.label}': ${error}`,
            "Recompute the explicit rectangular operands and result; use null only for excluded mask entries.",
            block.id,
          );
      }
      const whatIf = block.whatIf;
      if (
        whatIf &&
        (!(whatIf.min <= whatIf.initial && whatIf.initial <= whatIf.max) ||
          whatIf.step <= 0 ||
          whatIf.max <= whatIf.min ||
          whatIf.step > whatIf.max - whatIf.min ||
          !Number.isFinite(whatIf.min * whatIf.multiplier) ||
          !Number.isFinite(whatIf.max * whatIf.multiplier))
      )
        issue(
          "arithmetic",
          "Interactive example has invalid slider ranges or arithmetic.",
          "Use safe numeric min <= initial <= max, a positive step and finite operands.",
          block.id,
        );
    }
  }
  checkReferences(draft.check.sourceIds, sourceIds, "source", null);
  checkReferences(draft.check.criterionIds, criterionIds, "criterion", null);
  for (const id of criterionIds) {
    if (!taught.has(id) || !supported.has(id))
      issue(
        "missing-mechanism",
        "Promised criterion not taught by source-attributed instructional text.",
        "Add an explanation and causal mechanism that actually address this criterion.",
        null,
        id,
      );
    if (!draft.check.criterionIds.includes(id))
      issue(
        "check-validity",
        "Promised criterion not tested.",
        "Extend the unseen challenge to assess this criterion.",
        null,
        id,
      );
  }
  return findings;
}

function calculate(
  left: number,
  operator: "+" | "-" | "*" | "/",
  right: number,
): number | undefined {
  const result =
    operator === "+"
      ? left + right
      : operator === "-"
        ? left - right
        : operator === "*"
          ? left * right
          : left / right;
  return Number.isFinite(result) ? result : undefined;
}
function close(expected: number, actual: number) {
  return (
    Math.abs(expected - actual) <=
    1e-6 * Math.max(1, Math.abs(expected), Math.abs(actual))
  );
}

export function bindReview(
  draft: LessonDraft,
  critique: LessonCritique,
): LessonReview {
  const criteria = new Set(draft.session.criteria.map((c) => c.id));
  const blocks = new Set([...draft.blocks.map((b) => b.id), "check"]);
  const findings: LessonFinding[] = [...critique.findings];
  if (
    findings.some(
      (f) =>
        (f.criterionId !== null && !criteria.has(f.criterionId)) ||
        (f.blockId !== null && !blocks.has(f.blockId)),
    )
  ) {
    findings.push({
      severity: "blocker",
      kind: "format",
      criterionId: null,
      blockId: null,
      reason: "Critic returned an unknown location or criterion.",
      repair: "Bind review findings only to the exact current draft.",
    });
  }
  if (critique.verdict === "revise" && findings.length === 0) {
    findings.push({
      severity: "blocker",
      kind: "format",
      criterionId: null,
      blockId: null,
      reason: "Critic requested revision without actionable findings.",
      repair:
        "Identify what should be changed rather than returning an empty review.",
    });
  }
  return {
    ...critique,
    // Conservative: a model's 'pass' cannot erase its own major or blocker findings.
    verdict:
      critique.verdict === "revise" ||
      findings.some((f) => f.severity !== "minor")
        ? "revise"
        : "pass",
    findings: findings.slice(-20),
    revision: draft.revision,
    reviewPolicy: "lesson-critic-v1",
  };
}

// A proposal preview, not approved material and not the normal learning-session serving gate.
export function lessonPublicView(
  result: LessonAuthoringResult,
): LessonPublicView | null {
  const draft = result.draft;
  if (result.status !== "eligible-for-owner-review" || !draft) return null;
  if (
    result.technicalPolicy === "lesson-technical-v1" &&
    !result.technicalReviews.some(
      (r) =>
        r.revision === draft.revision &&
        r.verdict === "pass" &&
        bindTechnicalReview(draft, r).verdict === "pass" &&
        !r.validationFindings.length &&
        !r.findings.some((f) => f.severity !== "minor"),
    )
  )
    return null;

  if (
    inspectDraft(draft).length ||
    !result.reviews.some(
      (r) =>
        r.revision === draft.revision &&
        r.verdict === "pass" &&
        !r.findings.some((f) => f.severity !== "minor"),
    )
  )
    return null;
  return LessonPublicView.parse({
    revision: draft.revision,
    session: draft.session,
    promise: draft.promise,
    blocks: draft.blocks,
    check: {
      prompt: draft.check.prompt,
      criterionIds: draft.check.criterionIds,
      minutes: draft.check.minutes,
    },
    sources: draft.evidence.map(({ id, title, url, kind }) => ({
      id,
      title,
      url,
      kind,
    })),
    status: result.status,
  });
}
