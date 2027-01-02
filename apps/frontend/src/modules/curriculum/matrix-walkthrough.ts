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
