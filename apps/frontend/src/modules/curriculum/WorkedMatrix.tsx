import { useState, type ReactNode } from "react";
import {
  matrixCellWorking,
  matrixAdditionCellWorking,
} from "./matrix-walkthrough";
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
  highlightedRow,
  highlightedColumn,
}: {
  label: string;
  values: Matrix;
  unit?: string;
  highlightedRow?: number;
  highlightedColumn?: number;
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
                    (highlightedRow === undefined || highlightedRow === i) &&
                    (highlightedColumn === undefined ||
                      highlightedColumn === j) &&
                    (highlightedRow !== undefined ||
                      highlightedColumn !== undefined)
                      ? "curriculum-matrix-highlight"
                      : value === null || value === false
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
  add: "Elementwise matrix addition",
  "add-row-bias": "Add row bias",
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
  const [selectedRow, setRow] = useState(0);
  const [selectedColumn, setColumn] = useState(0);
  const row = Math.min(selectedRow, calculation.result.length - 1);
  const column = Math.min(selectedColumn, calculation.result[0]!.length - 1);
  const working =
    calculation.operation === "matmul"
      ? matrixCellWorking(calculation, row, column)
      : undefined;
  const addition =
    calculation.operation === "add" || calculation.operation === "add-row-bias"
      ? matrixAdditionCellWorking(calculation, row, column)
      : undefined;
  let inputs: ReactNode;
  let explanation: string | undefined;
  switch (calculation.operation) {
    case "matmul":
      inputs = (
        <>
          <MatrixGrid
            label="Left input"
            values={calculation.left}
            highlightedRow={row}
          />
          <span className="curriculum-matrix-symbol" aria-label="multiplied by">
            ×
          </span>
          <MatrixGrid
            label="Right input"
            values={calculation.right}
            highlightedColumn={column}
          />
        </>
      );
      explanation =
        "Each output cell is the dot product of a left-input row and a right-input column.";
      break;
    case "add":
      inputs = (
        <>
          <MatrixGrid
            label="Left input"
            values={calculation.left}
            highlightedRow={row}
            highlightedColumn={column}
          />
          <span className="curriculum-matrix-symbol" aria-label="plus">
            +
          </span>
          <MatrixGrid
            label="Right input"
            values={calculation.right}
            highlightedRow={row}
            highlightedColumn={column}
          />
        </>
      );
      explanation =
        "Add corresponding cells from the two matrices; their shapes must match.";
      break;
    case "add-row-bias":
      inputs = (
        <>
          <MatrixGrid
            label="Input"
            values={calculation.matrix}
            highlightedRow={row}
            highlightedColumn={column}
          />
          <span className="curriculum-matrix-symbol" aria-label="plus">
            +
          </span>
          <MatrixGrid
            label="Bias (reused for every row)"
            values={[calculation.bias]}
            highlightedRow={0}
            highlightedColumn={column}
          />
        </>
      );
      explanation =
        "The same bias vector is broadcast across every row. Each result is the input value plus the bias for its column.";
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
      {(working || addition) && (
        <fieldset className="curriculum-matrix-picker">
          <legend>Explore a result cell</legend>
          <label>
            Row
            <select
              aria-label="Result row"
              value={row}
              onChange={(event) => setRow(Number(event.target.value))}
            >
              {calculation.result.map((_, index) => (
                <option key={index} value={index}>
                  {index + 1}
                </option>
              ))}
            </select>
          </label>
          <label>
            Column
            <select
              aria-label="Result column"
              value={column}
              onChange={(event) => setColumn(Number(event.target.value))}
            >
              {calculation.result[0]!.map((_, index) => (
                <option key={index} value={index}>
                  {index + 1}
                </option>
              ))}
            </select>
          </label>
        </fieldset>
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
          {...(working || addition
            ? { highlightedRow: row, highlightedColumn: column }
            : {})}
        />
      </div>
      {working && (
        <div className="curriculum-matrix-working" aria-live="polite">
          <p>
            <strong>
              Result [{row + 1}, {column + 1}]
            </strong>
            : pair the highlighted left row and right column, multiply each
            pair, then add.
          </p>
          <ol className="curriculum-matrix-terms">
            {working.terms.map((term, index) => (
              <li
                key={index}
                title={`${term.left} × ${term.right} = ${term.product}`}
              >
                {cellText(term.left)} × {cellText(term.right)} ={" "}
                {cellText(term.product)}
              </li>
            ))}
          </ol>
          <p className="curriculum-matrix-sum" title={String(working.sum)}>
            Sum: {cellText(working.sum)} {calculation.unit}
            {cellText(working.sum) !== cellText(working.result) &&
              ` · Stored result: ${cellText(working.result)}`}
          </p>
        </div>
      )}
      {addition && (
        <div className="curriculum-matrix-working" aria-live="polite">
          <p>
            <strong>
              Result [{row + 1}, {column + 1}]
            </strong>
            :{" "}
            {calculation.operation === "add-row-bias"
              ? `add the bias for column ${column + 1}, reused for every row.`
              : "add the two highlighted input cells."}
          </p>
          <p
            className="curriculum-matrix-addition"
            title={`${addition.left} + ${addition.right} = ${addition.sum}`}
          >
            {cellText(addition.left)} + {cellText(addition.right)} ={" "}
            {cellText(addition.sum)} {calculation.unit}
            {cellText(addition.sum) !== cellText(addition.result) &&
              ` · Stored result: ${cellText(addition.result)}`}
          </p>
        </div>
      )}
      <p className="curriculum-meta">
        {explanation} Display values may be rounded for readability. Each cell's
        accessible label and title preserve its exact value.
      </p>
    </section>
  );
}
