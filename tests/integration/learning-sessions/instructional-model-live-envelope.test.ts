import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { z } from "zod";
import { LessonDraftResponse } from "../../../apps/backend/src/modules/learning-sessions/adapters/instructional-model.validators.ts";

// Validate the exact raw envelopes captured from the actual integrated Pro
// calls that exposed this schema mismatch. No fabricated model response.
const reportDirectory = process.env.BAYMAX_LIVE_INSTRUCTIONAL_ENVELOPES;
test(
  "normalize observed display-code wrapper without accepting textual arithmetic",
  {
    skip: !reportDirectory
      ? "Supply directory of actual integrated model-response-1..4.json artifacts."
      : false,
  },
  async () => {
    if (!reportDirectory) throw new Error("Live response directory required");
    for (const i of [1, 2, 3, 4]) {
      const raw = z
        .object({ content: z.string() })
        .parse(
          JSON.parse(
            await readFile(
              join(reportDirectory, `model-response-${i}.json`),
              "utf8",
            ),
          ),
        );
      const parsed = LessonDraftResponse.safeParse(JSON.parse(raw.content));
      if (i === 4) {
        // This actual response used text transforms in the numeric arithmetic
        // field. It must be re-authored using the qualitative reasoning shape.
        assert.equal(parsed.success, false);
        continue;
      }
      assert.ok(parsed.success);
      const lab = parsed.data.blocks.find((b) => b.kind === "lab");
      assert.ok(
        lab?.code,
        "Actual optional:{code} wrapper must preserve the displayed code",
      );
      assert.equal(Object.hasOwn(lab, "optional"), false);
      if (i === 2) {
        const example = parsed.data.blocks.find(
          (b) => b.kind === "worked-example",
        );
        assert.ok(example);
        assert.ok(example.assumptions.some((a) => typeof a.value === "string"));
        assert.ok(example.calculations.length > 0);
      }
    }
  },
);

test(
  "validate actual Pro attention arithmetic and reject its incorrect softmax",
  {
    skip: !reportDirectory
      ? "Supply directory containing actual integrated model-response-10.json."
      : false,
  },
  async () => {
    if (!reportDirectory) throw new Error("Live response directory required");
    const { MatrixCalculation } =
      await import("@baymax/contracts/learning-sessions/lesson-draft");
    const { matrixCalculationError } =
      await import("../../../packages/learning-session-engine/src/modules/authoring/matrix.policy.ts");
    const raw = z
      .object({ content: z.string() })
      .parse(
        JSON.parse(
          await readFile(
            join(reportDirectory, "model-response-10.json"),
            "utf8",
          ),
        ),
      );
    // Decode verbatim arrays from this actual malformed response only for
    // diagnostic revalidation; the production parser never guesses operations.
    const block = z
      .object({
        blocks: z.array(z.object({ kind: z.string() }).passthrough()),
      })
      .parse(JSON.parse(raw.content))
      .blocks.find((b) => b.kind === "worked-example");
    const rows = z
      .array(
        z.object({
          label: z.string(),
          left: z.string(),
          right: z.union([z.string(), z.number()]),
          result: z.string(),
          unit: z.string(),
        }),
      )
      .parse(block?.calculations);
    for (const row of rows.slice(0, 4)) {
      const calc = MatrixCalculation.parse({
        operation: "matmul",
        label: row.label,
        unit: row.unit,
        left: JSON.parse(row.left),
        right: JSON.parse(String(row.right)),
        result: JSON.parse(row.result),
      });
      assert.equal(matrixCalculationError(calc), undefined);
    }
    const scaled = rows[4],
      softmax = rows[5];
    assert.ok(scaled && softmax && typeof scaled.right === "number");
    const scaling = MatrixCalculation.parse({
      operation: "scale",
      label: scaled.label,
      unit: scaled.unit,
      matrix: JSON.parse(scaled.left),
      factor: 1 / scaled.right,
      result: JSON.parse(scaled.result),
    });
    assert.ok(
      matrixCalculationError(scaling),
      "Four-decimal rounding misses the specified precision",
    );
    const weights = MatrixCalculation.parse({
      operation: "row-softmax",
      label: softmax.label,
      unit: softmax.unit,
      logits: JSON.parse(scaled.result),
      result: JSON.parse(softmax.result),
    });
    assert.ok(
      matrixCalculationError(weights),
      "Actual Pro weights were wrong, not merely misformatted",
    );
  },
);

const liveMatrixDraft = process.env.BAYMAX_LIVE_MATRIX_DRAFT;
test(
  "derive canonical matrices from actual typed Pro candidate before review",
  {
    skip: !liveMatrixDraft
      ? "Supply the actual typed Pro matrix report with incorrect probabilities."
      : false,
  },
  async () => {
    if (!liveMatrixDraft) throw new Error("Actual matrix report required");
    const { LessonAuthoringResult } =
      await import("@baymax/contracts/learning-sessions/lesson-draft");
    const { matrixCalculationError } =
      await import("../../../packages/learning-session-engine/src/modules/authoring/matrix.policy.ts");
    const report = z
      .object({ result: LessonAuthoringResult })
      .parse(JSON.parse(await readFile(liveMatrixDraft, "utf8")));
    const draft = report.result.draft;
    assert.ok(draft);
    const original = draft.blocks.find((b) => b.kind === "worked-example");
    assert.ok(original);
    assert.ok(
      original.matrixCalculations.some((calc) => matrixCalculationError(calc)),
    );
    const canonical = LessonDraftResponse.parse({
      promise: draft.promise,
      blocks: draft.blocks,
      check: draft.check,
    });
    const example = canonical.blocks.find((b) => b.kind === "worked-example");
    assert.ok(example);
    assert.ok(example.matrixCalculations.length > 0);
    for (const row of example.matrixCalculations) {
      assert.equal(row.computedBy, "deterministic-matrix-v1");
      assert.equal(matrixCalculationError(row), undefined);
    }
    // The actual candidate's wrong softmax is not silently treated as the
    // source of truth; the semantic critic must still reconcile its use.
    const before = original.matrixCalculations.find(
      (row) => row.operation === "row-softmax",
    );
    const after = example.matrixCalculations.find(
      (row) => row.operation === "row-softmax",
    );
    assert.ok(before && after);
    assert.notDeepEqual(before.result, after.result);
    // Replay the same actual five-step attention chain using explicit prior
    // references instead of independently authored intermediate values.
    const actualRows = original.matrixCalculations;
    assert.deepEqual(
      actualRows.map((row) => row.operation),
      ["matmul", "scale", "mask", "row-softmax", "matmul"],
    );
    const operandByIndex = [
      null,
      "matrix",
      "matrix",
      "logits",
      "left",
    ] as const;
    const linkedRows = actualRows.map((row, i) => {
      const { result: _result, ...rest } = row;
      const operand = operandByIndex[i];
      return {
        ...rest,
        stepId: `actual-row-${i}`,
        ...(operand ? { [operand]: { from: `actual-row-${i - 1}` } } : {}),
      };
    });
    const linked = LessonDraftResponse.parse({
      promise: draft.promise,
      blocks: draft.blocks.map((b) =>
        b.kind === "worked-example"
          ? { ...b, matrixCalculations: linkedRows }
          : b,
      ),
      check: draft.check,
    });
    const linkedExample = linked.blocks.find(
      (b) => b.kind === "worked-example",
    );
    assert.ok(linkedExample);
    for (const row of linkedExample.matrixCalculations) {
      assert.equal(matrixCalculationError(row), undefined);
    }
    const final = linkedExample.matrixCalculations.at(-1);
    const prior = linkedExample.matrixCalculations.at(-2);
    assert.ok(final?.operation === "matmul" && prior);
    assert.deepEqual(final.left, prior.result);
    assert.equal(final.inputRefs?.left, "actual-row-3");
    const lab = linked.blocks.find((b) => b.kind === "lab");
    assert.ok(lab?.referenceMatrices);
    assert.equal(lab.referenceMatrices.version, "deterministic-matrix-v1");
    assert.deepEqual(
      lab.referenceMatrices.rows.map((row) => row.result),
      linkedExample.matrixCalculations.map((row) => row.result),
    );
    assert.equal(lab.referenceMatrices.rows.at(-1)?.stepId, "actual-row-4");
  },
);

const liveBiasDraft = process.env.BAYMAX_LIVE_BIAS_DRAFT;
test(
  "validate actual Pro linear layer with explicitly typed row bias",
  {
    skip: !liveBiasDraft
      ? "Supply actual integrated Day3 expert-plan private result."
      : false,
  },
  async () => {
    if (!liveBiasDraft) throw new Error("Actual bias report required");
    const { LessonAuthoringResult, MatrixCalculation } =
      await import("@baymax/contracts/learning-sessions/lesson-draft");
    const { matrixCalculationError } =
      await import("../../../packages/learning-session-engine/src/modules/authoring/matrix.policy.ts");
    const report = z
      .object({ result: LessonAuthoringResult })
      .parse(JSON.parse(await readFile(liveBiasDraft, "utf8")));
    const example = report.result.draft?.blocks.find(
      (b) => b.kind === "worked-example",
    );
    assert.ok(example);
    const row = example.matrixCalculations.find(
      (calc) => calc.label === "Add bias (broadcast)",
    );
    assert.ok(row?.operation === "scale");
    assert.ok(matrixCalculationError(row));
    const bias = example.assumptions.find((a) => a.label === "Bias b");
    assert.equal(typeof bias?.value, "string");
    // The actual Pro model supplied these exact operands and values but
    // mislabeled addition as multiplication. Explicit row-bias validates.
    const corrected = MatrixCalculation.parse({
      operation: "add-row-bias",
      label: row.label,
      unit: row.unit,
      matrix: row.matrix,
      bias: JSON.parse(String(bias?.value)),
      result: row.result,
    });
    assert.equal(matrixCalculationError(corrected), undefined);
  },
);

const liveUnitSet = process.env.BAYMAX_LIVE_UNIT_DRAFT;
test(
  "reject positional matrix reference lookup observed in actual compact unit",
  {
    skip: !liveUnitSet ? "Supply actual compact unit-set report." : false,
  },
  async () => {
    if (!liveUnitSet) throw new Error("Actual unit set report required");
    const { LessonDayUnitAuthoringResult } =
      await import("@baymax/contracts/learning-sessions/lesson-draft");
    const { inspectDraft } =
      await import("../../../packages/learning-session-engine/src/modules/authoring/authoring.policy.ts");
    const report = z
      .object({ result: LessonDayUnitAuthoringResult })
      .parse(JSON.parse(await readFile(liveUnitSet, "utf8")));
    const draft = report.result.units[1]?.result.draft;
    assert.ok(draft);
    assert.ok(
      inspectDraft(draft).some((finding) =>
        finding.reason.includes("positional row index"),
      ),
    );
  },
);

const repairPrior = process.env.BAYMAX_LIVE_REPAIR_PRIOR;
const repairCandidate = process.env.BAYMAX_LIVE_REPAIR_CANDIDATE;
const repairReview = process.env.BAYMAX_LIVE_REPAIR_REVIEW;
test(
  "preserve previously reviewed sections in actual regressed tokenizer repair",
  {
    skip: !(repairPrior && repairCandidate && repairReview)
      ? "Supply actual prior/candidate reports and independent repair findings."
      : false,
  },
  async () => {
    if (!(repairPrior && repairCandidate && repairReview))
      throw new Error("Actual repair artifacts required");
    const { LessonAuthoringResult, LessonDraftContent, LessonFinding } =
      await import("@baymax/contracts/learning-sessions/lesson-draft");
    const { lessonRepairScope, mergeLessonRepair } =
      await import("../../../packages/learning-session-engine/src/modules/authoring/repair.policy.ts");
    const report = async (path: string) =>
      z
        .object({ result: LessonAuthoringResult })
        .parse(JSON.parse(await readFile(path, "utf8"))).result;
    const before = await report(repairPrior);
    const after = await report(repairCandidate);
    assert.ok(before.draft && after.draft);
    const content = (draft: NonNullable<typeof before.draft>) =>
      LessonDraftContent.parse({
        promise: draft.promise,
        blocks: draft.blocks,
        check: draft.check,
      });
    const prior = content(before.draft);
    const candidate = content(after.draft);
    const findings = [
      ...before.findings,
      ...LessonFinding.array().parse(
        JSON.parse(await readFile(repairReview, "utf8")),
      ),
    ];
    const scope = lessonRepairScope(prior, findings);
    assert.deepEqual(scope, {
      kind: "sections",
      blockIds: ["lab"],
      check: true,
      requiredBlockIds: [],
      requiredCheck: true,
    });
    const originalExample = prior.blocks.find(
      (b) => b.kind === "worked-example",
    );
    const regressedExample = candidate.blocks.find(
      (b) => b.kind === "worked-example",
    );
    assert.ok(originalExample && regressedExample);
    assert.notDeepEqual(originalExample, regressedExample);
    const result = mergeLessonRepair(prior, candidate, scope);
    assert.ok("content" in result);
    for (const block of prior.blocks.filter((b) => b.id !== "lab")) {
      assert.equal(
        JSON.stringify(result.content.blocks.find((b) => b.id === block.id)),
        JSON.stringify(block),
      );
    }
    assert.deepEqual(
      result.content.blocks.find((b) => b.id === "lab"),
      candidate.blocks.find((b) => b.id === "lab"),
    );
    assert.deepEqual(result.content.check, candidate.check);
    assert.equal(result.content.promise, prior.promise);
    // This replay demonstrates scope preservation only. The actual modified
    // private check was not sound; the final draft still requires real critique.
  },
);

const repairNoop = process.env.BAYMAX_LIVE_REPAIR_NOOP;
test(
  "reject actual model-passed repair with unchanged required transfer question",
  {
    skip: !(repairPrior && repairNoop && repairReview)
      ? "Supply actual prior/scoped no-op reports and independent repair finding."
      : false,
  },
  async () => {
    if (!(repairPrior && repairNoop && repairReview))
      throw new Error("Actual no-op repair artifacts required");
    const { LessonAuthoringResult, LessonDraftContent, LessonFinding } =
      await import("@baymax/contracts/learning-sessions/lesson-draft");
    const { lessonRepairScope, mergeLessonRepair } =
      await import("../../../packages/learning-session-engine/src/modules/authoring/repair.policy.ts");
    const report = async (path: string) =>
      z
        .object({ result: LessonAuthoringResult })
        .parse(JSON.parse(await readFile(path, "utf8"))).result;
    const before = await report(repairPrior);
    const after = await report(repairNoop);
    assert.ok(before.draft && after.draft);
    assert.equal(after.status, "eligible-for-owner-review");
    const content = (draft: NonNullable<typeof before.draft>) =>
      LessonDraftContent.parse({
        promise: draft.promise,
        blocks: draft.blocks,
        check: draft.check,
      });
    const prior = content(before.draft);
    const candidate = content(after.draft);
    assert.deepEqual(candidate.check, prior.check);
    const findings = [
      ...before.findings,
      ...LessonFinding.array().parse(
        JSON.parse(await readFile(repairReview, "utf8")),
      ),
    ];
    const result = mergeLessonRepair(
      prior,
      candidate,
      lessonRepairScope(prior, findings),
    );
    assert.ok("error" in result);
    assert.match(result.error, /Required assessment repair was unchanged/);
  },
);

const liveEnvironmentDirectory = process.env.BAYMAX_LIVE_ENVIRONMENT_DIR;
test(
  "canonicalize only authorized nested citations in actual environment-bound unit results",
  {
    skip: !liveEnvironmentDirectory
      ? "Supply directory of actual integrated environment-bound pilot results."
      : false,
  },
  async () => {
    if (!liveEnvironmentDirectory)
      throw new Error("Actual environment pilot directory required");
    const { LessonAuthoringResult, LessonDraftContent } =
      await import("@baymax/contracts/learning-sessions/lesson-draft");
    const { canonicalizeMechanismSources, inspectDraft } =
      await import("../../../packages/learning-session-engine/src/modules/authoring/authoring.policy.ts");
    for (const id of [
      "unit-20c5203e87db3b919eff080481e63266",
      "unit-27b971a659bdad0d44ae6babc4b03f9b",
    ]) {
      const raw = z
        .object({ result: LessonAuthoringResult })
        .parse(
          JSON.parse(
            await readFile(
              join(liveEnvironmentDirectory, `unit-${id}-private-result.json`),
              "utf8",
            ),
          ),
        );
      const draft = raw.result.draft;
      assert.ok(draft);
      assert.ok(
        inspectDraft(draft).some((f) =>
          f.reason.includes("Mechanism step cites a source outside"),
        ),
      );
      const original = LessonDraftContent.parse({
        promise: draft.promise,
        blocks: draft.blocks,
        check: draft.check,
      });
      const canonical = canonicalizeMechanismSources(draft, original);
      const originalMechanism = original.blocks.find(
        (b) => b.kind === "mechanism",
      );
      const merged = canonical.blocks.find((b) => b.kind === "mechanism");
      assert.ok(originalMechanism && merged);
      const authorized = new Set(draft.evidence.map((e) => e.id));
      assert.ok(merged.sourceIds.every((ref) => authorized.has(ref)));
      assert.deepEqual(merged.sourceIds, [
        ...new Set([
          ...originalMechanism.sourceIds,
          ...originalMechanism.steps.flatMap((step) => step.sourceIds),
        ]),
      ]);
      assert.ok(merged.sourceIds.length <= 12);
      assert.ok(
        !inspectDraft({ ...draft, ...canonical }).some((f) =>
          f.reason.includes("Mechanism step cites a source outside"),
        ),
      );
      // Reuse the actual captured response with one nested citation no
      // longer authorized. This tests the scope boundary, not model quality.
      const removed = merged.sourceIds.find(
        (ref) => !originalMechanism.sourceIds.includes(ref),
      );
      assert.ok(removed);
      const evidence = draft.evidence.filter((e) => e.id !== removed);
      const unauthorized = canonicalizeMechanismSources({ evidence }, original);
      assert.deepEqual(unauthorized, original);
      assert.ok(
        inspectDraft({ ...draft, ...unauthorized, evidence }).some((f) =>
          f.reason.includes("Unknown source reference"),
        ),
      );
    }
  },
);

const liveTechnicalReview = process.env.BAYMAX_LIVE_TECHNICAL_REVIEW;
const technicalDraftDirectory =
  process.env.BAYMAX_LIVE_TECHNICAL_DRAFT_DIR ?? liveEnvironmentDirectory;
test(
  "independent actual technical verifier blocks a pedagogic-eligible captured lesson",
  {
    skip: !(technicalDraftDirectory && liveTechnicalReview)
      ? "Supply actual owner-bound result directory and live technical-only audit."
      : false,
  },
  async () => {
    if (!(technicalDraftDirectory && liveTechnicalReview))
      throw new Error("Actual technical verification artifacts required");
    const { LessonAuthoringResult, LessonTechnicalReview } =
      await import("@baymax/contracts/learning-sessions/lesson-draft");
    const { lessonPublicView } =
      await import("../../../packages/learning-session-engine/src/modules/authoring/authoring.policy.ts");
    const { bindTechnicalReview } =
      await import("../../../packages/learning-session-engine/src/modules/authoring/technical-review.policy.ts");
    // The environment-specific latest pilot was historically pedagogic-pass.
    const prior = z
      .object({ result: LessonAuthoringResult })
      .parse(
        JSON.parse(
          await readFile(
            join(
              technicalDraftDirectory,
              "unit-unit-20c5203e87db3b919eff080481e63266-private-result.json",
            ),
            "utf8",
          ),
        ),
      ).result;
    const report = z
      .object({
        mode: z.literal("live-technical-review"),
        review: LessonTechnicalReview,
      })
      .parse(JSON.parse(await readFile(liveTechnicalReview, "utf8")));
    assert.ok(prior.draft);
    assert.equal(prior.status, "eligible-for-owner-review");
    assert.equal(report.review.revision, prior.draft.revision);
    const review = bindTechnicalReview(prior.draft, report.review);
    assert.equal(review.verdict, "revise");
    assert.equal(report.review.validationFindings.length, 0);
    assert.ok(
      review.validationFindings.some((f) =>
        f.reason.includes("omitted required material audit fields"),
      ),
    );
    assert.ok(review.verifiedClaims.length > 0);
    assert.ok(
      review.findings.some(
        (finding) =>
          finding.verification === "unverified" &&
          finding.claim.includes("start time"),
      ),
    );
    // A stored pedagogic pass cannot bypass newly required independent technical validation.
    assert.equal(
      lessonPublicView({
        ...prior,
        technicalPolicy: "lesson-technical-v1",
        technicalReviews: [review],
      }),
      null,
    );
    assert.equal(
      lessonPublicView({
        ...prior,
        technicalPolicy: "lesson-technical-v1",
        technicalReviews: [],
      }),
      null,
    );
    // Remove a genuinely cited excerpt from this actual packet to exercise
    // source authorization, not a fabricated model response.
    const ref = review.verifiedClaims[0]?.evidence[0]?.sourceId;
    assert.ok(ref);
    const missing = bindTechnicalReview(
      {
        ...prior.draft,
        evidence: prior.draft.evidence.filter((e) => e.id !== ref),
      },
      report.review,
    );
    assert.ok(
      missing.validationFindings.some((f) =>
        f.reason.includes("quote not present verbatim"),
      ),
    );
    assert.equal(missing.verdict, "revise");
  },
);

const liveSetupTechnicalReview = process.env.BAYMAX_LIVE_SETUP_TECHNICAL_REVIEW;
test(
  "reject actual setup technical false-pass missing required nested field coverage",
  {
    skip: !(liveEnvironmentDirectory && liveSetupTechnicalReview)
      ? "Supply actual setup draft and technical-only false-pass report."
      : false,
  },
  async () => {
    if (!(liveEnvironmentDirectory && liveSetupTechnicalReview))
      throw new Error("Actual setup audit artifacts required");
    const { LessonAuthoringResult, LessonTechnicalReview } =
      await import("@baymax/contracts/learning-sessions/lesson-draft");
    const { bindTechnicalReview, technicalCoverageKeys } =
      await import("../../../packages/learning-session-engine/src/modules/authoring/technical-review.policy.ts");
    const prior = z
      .object({ result: LessonAuthoringResult })
      .parse(
        JSON.parse(
          await readFile(
            join(
              liveEnvironmentDirectory,
              "unit-unit-53031a090fddccf55032d52cf955d356-private-result.json",
            ),
            "utf8",
          ),
        ),
      ).result;
    const report = z
      .object({ review: LessonTechnicalReview })
      .parse(JSON.parse(await readFile(liveSetupTechnicalReview, "utf8")));
    assert.ok(prior.draft);
    assert.equal(report.review.verdict, "pass");
    assert.equal(report.review.revision, prior.draft.revision);
    const interpretation = prior.draft.blocks.find(
      (b) => b.kind === "worked-example",
    );
    assert.ok(
      interpretation &&
        interpretation.interpretation.includes("prints model information"),
    );
    const keys = technicalCoverageKeys(prior.draft);
    assert.ok(
      keys.some(
        (key) =>
          key.blockId === interpretation.id && key.field === "interpretation",
      ),
    );
    assert.ok(keys.some((key) => key.field === "expectedObservation"));
    assert.ok(keys.some((key) => key.field === "code"));
    assert.ok(keys.some((key) => key.field === "checkAnswer"));
    const bound = bindTechnicalReview(prior.draft, report.review);
    assert.equal(bound.verdict, "revise");
    assert.ok(
      bound.validationFindings.some((finding) =>
        finding.reason.includes("omitted required material audit fields"),
      ),
    );
  },
);

test(
  "new compact orientation rejects actual historical executable lab scope drift",
  {
    skip: !technicalDraftDirectory
      ? "Supply actual latest owner-bound orientation result."
      : false,
  },
  async () => {
    if (!technicalDraftDirectory)
      throw new Error("Actual orientation artifact required");
    const { LessonAuthoringResult } =
      await import("@baymax/contracts/learning-sessions/lesson-draft");
    const { inspectDraft } =
      await import("../../../packages/learning-session-engine/src/modules/authoring/authoring.policy.ts");
    const prior = z
      .object({ result: LessonAuthoringResult })
      .parse(
        JSON.parse(
          await readFile(
            join(
              technicalDraftDirectory,
              "unit-unit-20c5203e87db3b919eff080481e63266-private-result.json",
            ),
            "utf8",
          ),
        ),
      ).result;
    assert.ok(prior.draft);
    assert.equal(prior.draft.session.unitKind, "concept");
    const lab = prior.draft.blocks.find((block) => block.kind === "lab");
    assert.ok(lab?.code?.language === "shell");
    assert.ok(
      !inspectDraft(prior.draft).some((f) =>
        f.reason.includes("explicit activity mode"),
      ),
    );
    // Apply the new authoring policy to the exact real captured content.
    // Historical artifacts remain readable; new concepts cannot repeat it.
    const findings = inspectDraft({
      ...prior.draft,
      authoringPolicy: "lesson-author-v2",
    });
    assert.ok(
      findings.some((f) =>
        f.reason.includes("lacks an explicit activity mode"),
      ),
    );
    assert.ok(
      findings.some((f) =>
        f.reason.includes("Non-execution lab contains executable code"),
      ),
    );
  },
);
