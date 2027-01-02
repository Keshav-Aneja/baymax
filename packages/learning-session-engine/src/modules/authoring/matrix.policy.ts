import type {
  MatrixCalculation,
  LessonBlock,
  MatrixReferenceArtifact,
} from "@baymax/contracts/learning-sessions/lesson-draft";

type NumberMatrix = readonly (readonly number[])[];
type MaskedMatrix = readonly (readonly (number | null)[])[];
function dimensions<T>(matrix: readonly (readonly T[])[]) {
  return [matrix.length, matrix[0]?.length ?? 0] as const;
}
function matchingShape<T, U>(
  a: readonly (readonly T[])[],
  b: readonly (readonly U[])[],
) {
  const [ar, ac] = dimensions(a),
    [br, bc] = dimensions(b);
  return ar === br && ac === bc;
}
// Match the pilot’s numerical correctness target; callers should retain
// at least 8 decimal places for intermediate non-integer results.
const close = (expected: number, actual: number) =>
  Number.isFinite(expected) &&
  Number.isFinite(actual) &&
  Math.abs(expected - actual) <= 1e-6;
function equals(expected: MaskedMatrix, actual: MaskedMatrix) {
  if (!matchingShape(expected, actual)) return false;
  return expected.every((r, i) =>
    r.every((value, j) => {
      const observed = actual[i]?.[j];
      return value === null
        ? observed === null
        : typeof observed === "number" && close(value, observed);
    }),
  );
}
function multiply(
  left: NumberMatrix,
  right: NumberMatrix,
): number[][] | undefined {
  const [, inner] = dimensions(left),
    [rightRows, cols] = dimensions(right);
  if (inner !== rightRows) return undefined;
  const result = left.map((row) =>
    Array.from({ length: cols }, (_, j) => {
      let total = 0;
      for (let k = 0; k < inner; k++)
        total += (row[k] ?? Number.NaN) * (right[k]?.[j] ?? Number.NaN);
      return total;
    }),
  );
  return result.every((r) => r.every(Number.isFinite)) ? result : undefined;
}
function transpose(matrix: NumberMatrix) {
  const [, columns] = dimensions(matrix);
  return Array.from({ length: columns }, (_, col) =>
    matrix.map((row) => row[col] ?? Number.NaN),
  );
}
function softmax(logits: MaskedMatrix): number[][] | undefined {
  const result: number[][] = [];
  for (const row of logits) {
    const included = row.filter((v): v is number => v !== null);
    if (!included.length) return undefined;
    const max = Math.max(...included);
    // Subtract the row max for numerical stability. Explicit null is
    // excluded, never treated as zero logits or passed to Math.exp.
    const weights = row.map((value) =>
      value === null ? 0 : Math.exp(value - max),
    );
    const total = weights.reduce((sum, v) => sum + v, 0);
    if (!Number.isFinite(total) || total <= 0) return undefined;
    result.push(weights.map((v) => v / total));
  }
  return result;
}
/** Pure canonical result: explicit operation and operands only, no authored result. */
export function computedMatrixResult(
  calc: MatrixCalculation,
): (number | null)[][] | undefined {
  switch (calc.operation) {
    case "matmul":
      return multiply(calc.left, calc.right);
    case "add":
      return matchingShape(calc.left, calc.right)
        ? calc.left.map((row, i) =>
            row.map((v, j) => v + (calc.right[i]?.[j] ?? Number.NaN)),
          )
        : undefined;
    case "add-row-bias":
      return dimensions(calc.matrix)[1] === calc.bias.length
        ? calc.matrix.map((row) =>
            row.map((v, j) => v + (calc.bias[j] ?? Number.NaN)),
          )
        : undefined;
    case "scale":
      return calc.matrix.map((row) => row.map((v) => v * calc.factor));
    case "transpose":
      return transpose(calc.matrix);
    case "mask":
      return matchingShape(calc.matrix, calc.allowed)
        ? calc.matrix.map((row, i) =>
            row.map((value, j) =>
              calc.allowed[i]?.[j] === true ? value : null,
            ),
          )
        : undefined;
    case "row-softmax":
      return softmax(calc.logits);
  }
}
export function matrixCalculationError(
  calc: MatrixCalculation,
): string | undefined {
  const expected = computedMatrixResult(calc);
  if (!expected || !equals(expected, calc.result))
    return "Matrix operation dimensions, operands or result are incorrect.";
  if (
    calc.operation === "row-softmax" &&
    calc.result.some(
      (row, i) =>
        row.some(
          (v, j) => v < 0 || v > 1 || (calc.logits[i]?.[j] === null && v !== 0),
        ) || Math.abs(row.reduce((sum, v) => sum + v, 0) - 1) > 8e-6,
    )
  )
    return "Softmax rows must contain valid probabilities, total one and zero probability for masked entries.";
  return undefined;
}

/** Immutable lab reference payload derived only from prior canonical rows covering its criteria. */
export function matrixReferenceArtifact(
  blocks: readonly LessonBlock[],
  lab: Extract<LessonBlock, { kind: "lab" }>,
): MatrixReferenceArtifact | undefined {
  const rows: MatrixReferenceArtifact["rows"] = [];
  for (const block of blocks) {
    if (block.id === lab.id) break; // only material already taught
    if (
      block.kind !== "worked-example" ||
      !block.criterionIds.some((id) => lab.criterionIds.includes(id))
    )
      continue;
    for (const [index, calc] of block.matrixCalculations.entries()) {
      if (
        calc.computedBy !== "deterministic-matrix-v1" ||
        matrixCalculationError(calc)
      )
        continue;
      rows.push({
        blockId: block.id,
        stepId: calc.stepId ?? `matrix-row-${index + 1}`,
        label: calc.label,
        result: calc.result,
      });
    }
  }
  return rows.length && rows.length <= 36
    ? { version: "deterministic-matrix-v1", rows }
    : undefined;
}
