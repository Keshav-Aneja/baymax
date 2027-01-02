import type { MatrixCalculation } from "@baymax/contracts/learning-sessions/lesson-draft";

type Matmul = Extract<MatrixCalculation, { operation: "matmul" }>;

/** Derive the selected cell's dot product from validated numeric operands only. */
export function matrixCellWorking(
  calculation: Matmul,
  row: number,
  column: number,
) {
  const terms = calculation.left[row]!.map((left, index) => {
    const right = calculation.right[index]![column]!;
    return { left, right, product: left * right };
  });
  const sum = terms.reduce((total, term) => total + term.product, 0);
  return { terms, sum, result: calculation.result[row]![column]! };
}

type MatrixAddition = Extract<
  MatrixCalculation,
  { operation: "add" | "add-row-bias" }
>;
/** Inspect an elementwise sum, broadcasting only the validated row-bias vector. */
export function matrixAdditionCellWorking(
  calculation: MatrixAddition,
  row: number,
  column: number,
) {
  const left =
    calculation.operation === "add"
      ? calculation.left[row]![column]!
      : calculation.matrix[row]![column]!;
  const right =
    calculation.operation === "add"
      ? calculation.right[row]![column]!
      : calculation.bias[column]!;
  return {
    left,
    right,
    sum: left + right,
    result: calculation.result[row]![column]!,
  };
}
