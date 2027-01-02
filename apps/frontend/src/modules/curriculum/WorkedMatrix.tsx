import type { ReactNode } from "react";
import type { MatrixCalculation } from "@baymax/contracts/learning-sessions/lesson-draft";

type Cell = number | boolean | null;
type Matrix = readonly (readonly Cell[])[];
const compactNumber = new Intl.NumberFormat(undefined, {
  maximumFractionDigits: 6,
  useGrouping: false,
});
function cellText(value: Cell) {
  if (value === null) return "−∞";
  if (typeof value === "boolean") return value ? "Keep" : "Mask";
  if (value !== 0 && (Math.abs(value) < 0.000001 || Math.abs(value) >= 1e9))
    return value.toExponential(4);
  return compactNumber.format(value);
}
function cellLabel(value: Cell) {
  if (value === null) return "Masked entry, negative infinity";
  if (typeof value === "boolean") return value ? "Allowed" : "Masked";
  return String(value);
}

/** Read-only semantic table: all cells originate in a validated matrix value. */
function MatrixGrid({
  label,
  values,
  unit,
}: {
  label: string;
  values: Matrix;
  unit?: string;
}) {
  const columns = values[0]?.length ?? 0;
  return (
    <div
      className="curriculum-matrix-frame"
      role="region"
      aria-label={`${label} matrix, ${values.length} rows and ${columns} columns`}
      tabIndex={0}
    >
      <table className="curriculum-matrix-table">
        <caption>
          {label}{" "}
          <span>
            {values.length} × {columns}
            {unit ? ` · ${unit}` : ""}
          </span>
        </caption>
        <thead>
          <tr>
            <th scope="col" aria-label="Rows and columns">
              r/c
            </th>
            {Array.from({ length: columns }, (_, index) => (
              <th key={index} scope="col" aria-label={`Column ${index + 1}`}>
                {index + 1}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {values.map((row, i) => (
            <tr key={i}>
              <th scope="row" aria-label={`Row ${i + 1}`}>
                {i + 1}
              </th>
              {row.map((value, j) => (
                <td
                  key={j}
                  className={
                    value === null || value === false
                      ? "curriculum-masked-cell"
                      : value === true
                        ? "curriculum-allowed-cell"
                        : undefined
                  }
                  aria-label={cellLabel(value)}
                  title={cellLabel(value)}
                >
                  {cellText(value)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const labels: Record<MatrixCalculation["operation"], string> = {
  matmul: "Matrix multiplication",
  scale: "Scalar multiplication",
  transpose: "Transpose (swap rows and columns)",
  mask: "Apply attention mask",
  "row-softmax": "Row-wise softmax",
};

/** The server verifies shapes and arithmetic. This renderer does not run any model-provided code. */
export default function WorkedMatrix({
  calculation,
}: {
  calculation: MatrixCalculation;
}) {
  let inputs: ReactNode;
  let explanation: string | undefined;
  switch (calculation.operation) {
    case "matmul":
      inputs = (
        <>
          <MatrixGrid label="Left input" values={calculation.left} />
          <span className="curriculum-matrix-symbol" aria-label="multiplied by">
            ×
          </span>
          <MatrixGrid label="Right input" values={calculation.right} />
        </>
      );
      explanation =
        "Each output cell is the dot product of a left-input row and a right-input column.";
      break;
    case "scale":
      inputs = (
        <>
          <MatrixGrid label="Input" values={calculation.matrix} />
          <span className="curriculum-matrix-symbol">
            × {cellText(calculation.factor)}
          </span>
        </>
      );
      explanation = "The scalar multiplies every element of the input.";
      break;
    case "transpose":
      inputs = <MatrixGrid label="Input" values={calculation.matrix} />;
      explanation =
        "Rows become columns; the value at row i, column j moves to row j, column i.";
      break;
    case "mask":
      inputs = (
        <>
          <MatrixGrid label="Input scores" values={calculation.matrix} />
          <span className="curriculum-matrix-symbol" aria-hidden="true">
            with
          </span>
          <MatrixGrid label="Allowed positions" values={calculation.allowed} />
        </>
      );
      explanation =
        "Keep preserves the score, Mask excludes it. −∞ denotes an excluded score, not a finite numeric value.";
      break;
    case "row-softmax":
      inputs = <MatrixGrid label="Input logits" values={calculation.logits} />;
      explanation =
        "Softmax normalizes each row independently. A masked entry (−∞) receives probability zero.";
      break;
  }
  return (
    <section
      className="curriculum-matrix-operation"
      data-operation={calculation.operation}
    >
      <p className="curriculum-kicker">{labels[calculation.operation]}</p>
      <h5>{calculation.label}</h5>
      {calculation.computedBy === "deterministic-matrix-v1" && (
        <p className="curriculum-matrix-provenance">
          Computed from the displayed inputs · verified arithmetic
        </p>
      )}
      <div className="curriculum-matrix-expression">
        {inputs}
        <span className="curriculum-matrix-symbol" aria-label="gives result">
          →
        </span>
        <MatrixGrid
          label="Result"
          values={calculation.result}
          unit={calculation.unit}
        />
      </div>
      <p className="curriculum-meta">
        {explanation} Display values may be rounded for readability. Each cell's
        accessible label and title preserve its exact value.
      </p>
    </section>
  );
}
