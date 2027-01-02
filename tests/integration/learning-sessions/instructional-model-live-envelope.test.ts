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
