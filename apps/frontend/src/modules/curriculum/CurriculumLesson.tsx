import { Fragment, useId, useState } from "react";
import type { LessonPublicView } from "@baymax/contracts/learning-sessions/lesson-draft";

import WorkedMatrix from "./WorkedMatrix";

type Block = LessonPublicView["blocks"][number];
type Source = LessonPublicView["sources"][number];
const numberFormat = new Intl.NumberFormat(undefined, {
  maximumFractionDigits: 5,
});

function safeLink(value: string): string | undefined {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:"
      ? url.href
      : undefined;
  } catch {
    return undefined;
  }
}

function Sources({
  ids,
  sources,
}: {
  ids: readonly string[];
  sources: readonly Source[];
}) {
  const selected = sources.filter((source) => ids.includes(source.id));
  if (!selected.length) return null;
  return (
    <details>
      <summary>Supporting sources ({selected.length})</summary>
      <ul className="curriculum-sources">
        {selected.map((source) => {
          const href = safeLink(source.url);
          return (
            <li key={source.id}>
              <span className="badge">{source.kind.replaceAll("-", " ")}</span>
              {href ? (
                <a href={href} target="_blank" rel="noreferrer noopener">
                  {source.title}
                </a>
              ) : (
                source.title
              )}
            </li>
          );
        })}
      </ul>
    </details>
  );
}

function Mechanism({
  block,
  sources,
}: {
  block: Extract<Block, { kind: "mechanism" }>;
  sources: readonly Source[];
}) {
  const [active, setActive] = useState(0);
  const step = block.steps[active];
  if (!step) return null;
  return (
    <div
      className="curriculum-mechanism"
      aria-label="Explore the mechanism step by step"
    >
      <div className="curriculum-mechanism-tabs">
        {block.steps.map((item, index) => (
          <Fragment key={index}>
            {index > 0 && (
              <span className="curriculum-mechanism-arrow" aria-hidden="true">
                →
              </span>
            )}
            <button
              type="button"
              aria-pressed={active === index}
              onClick={() => setActive(index)}
            >
              {index + 1}. {item.label}
            </button>
          </Fragment>
        ))}
      </div>
      <div className="curriculum-mechanism-detail">
        <div aria-live="polite">
          <h5>
            Step {active + 1} of {block.steps.length}: {step.label}
          </h5>
          <p>{step.detail}</p>
          <Sources ids={step.sourceIds} sources={sources} />
        </div>
        <div className="curriculum-actions">
          <button
            type="button"
            className="quiet"
            disabled={active === 0}
            onClick={() => setActive((index) => index - 1)}
          >
            ← Previous
          </button>
          <button
            type="button"
            className="quiet"
            disabled={active + 1 >= block.steps.length}
            onClick={() => setActive((index) => index + 1)}
          >
            Next step →
          </button>
        </div>
      </div>
    </div>
  );
}

type WhatIf = NonNullable<Extract<Block, { kind: "worked-example" }>["whatIf"]>;
function Calculator({ model }: { model: WhatIf }) {
  const [value, setValue] = useState(model.initial);
  const id = useId();
  const baseline = model.initial * model.multiplier;
  const result = value * model.multiplier;
  const max = Math.max(
    Math.abs(model.min * model.multiplier),
    Math.abs(model.max * model.multiplier),
    Math.abs(baseline),
    1,
  );
  const finite =
    Number.isFinite(result) &&
    Number.isFinite(baseline) &&
    Number.isFinite(max);
  return (
    <div className="curriculum-calculator">
      <p className="curriculum-kicker">Try it yourself</p>
      <label htmlFor={id}>
        {model.label}:{" "}
        <strong>
          {numberFormat.format(value)} {model.unit}
        </strong>
      </label>
      <input
        id={id}
        type="range"
        min={model.min}
        max={model.max}
        step={model.step}
        value={value}
        onChange={(event) => setValue(Number(event.target.value))}
      />
      <div className="curriculum-calculator-range">
        <span>
          {numberFormat.format(model.min)} {model.unit}
        </span>
        <span>
          {numberFormat.format(model.max)} {model.unit}
        </span>
      </div>
      <p className="curriculum-calculator-output" role="status">
        {Number.isFinite(result)
          ? `${numberFormat.format(result)} ${model.resultUnit}`
          : "Result outside supported range"}
      </p>
      <p className="curriculum-meta">
        Illustrative linear calculation: {numberFormat.format(value)} ×{" "}
        {numberFormat.format(model.multiplier)}. Other assumptions remain fixed.
      </p>
      {finite && baseline >= 0 && result >= 0 && (
        <div aria-label="Comparison to starting value">
          {[
            { label: "Starting", value: baseline },
            { label: "Changed", value: result },
          ].map((item) => (
            <div key={item.label} className="curriculum-bar-row">
              <span>{item.label}</span>
              <div aria-hidden="true" className="curriculum-bar-track">
                <span
                  style={{ width: `${(Math.abs(item.value) / max) * 100}%` }}
                />
              </div>
              <strong>
                {numberFormat.format(item.value)} {model.resultUnit}
              </strong>
            </div>
          ))}
        </div>
      )}
      <button
        type="button"
        className="quiet"
        onClick={() => setValue(model.initial)}
      >
        Reset
      </button>
    </div>
  );
}

function WorkedExample({
  block,
}: {
  block: Extract<Block, { kind: "worked-example" }>;
}) {
  const [showCalculation, setShowCalculation] = useState(false);
  return (
    <>
      {block.assumptions.length > 0 && (
        <table className="curriculum-table">
          <caption className="curriculum-meta">
            Example assumptions (illustrative inputs)
          </caption>
          <thead>
            <tr>
              <th scope="col">Input</th>
              <th scope="col">Value</th>
            </tr>
          </thead>
          <tbody>
            {block.assumptions.map((input, index) => (
              <tr key={index}>
                <td>{input.label}</td>
                <td className="curriculum-math">
                  {typeof input.value === "number"
                    ? numberFormat.format(input.value)
                    : input.value}{" "}
                  {input.unit}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="curriculum-meta">
        Make a prediction before revealing the working.
      </p>
      <button
        type="button"
        className="quiet"
        aria-expanded={showCalculation}
        onClick={() => setShowCalculation((shown) => !shown)}
      >
        {showCalculation ? "Hide working" : "Reveal working"}
      </button>
      {showCalculation && (
        <>
          {block.calculations.length > 0 && (
            <table className="curriculum-table">
              <thead>
                <tr>
                  <th scope="col">Calculation</th>
                  <th scope="col">Result</th>
                </tr>
              </thead>
              <tbody>
                {block.calculations.map((calculation, index) => (
                  <tr key={index}>
                    <td>
                      {calculation.label}
                      <br />
                      <span className="curriculum-math">
                        {numberFormat.format(calculation.left)}{" "}
                        {calculation.operator}{" "}
                        {numberFormat.format(calculation.right)}
                      </span>
                    </td>
                    <td className="curriculum-math">
                      {numberFormat.format(calculation.result)}{" "}
                      {calculation.unit}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {block.matrixCalculations.map((calculation, index) => (
            <WorkedMatrix key={index} calculation={calculation} />
          ))}
          {block.reasoning.length > 0 && (
            <ol
              className="curriculum-reasoning"
              aria-label="Qualitative reasoning steps"
            >
              {block.reasoning.map((step, index) => (
                <li key={index}>
                  <h5>
                    <span>{index + 1}</span> {step.label}
                  </h5>
                  <div className="curriculum-reasoning-flow">
                    <div>
                      <strong>Input</strong>
                      <p>{step.input}</p>
                    </div>
                    <span
                      className="curriculum-matrix-symbol"
                      aria-hidden="true"
                    >
                      →
                    </span>
                    <div className="curriculum-transform">
                      <strong>Transformation</strong>
                      <p>{step.transformation}</p>
                    </div>
                    <span
                      className="curriculum-matrix-symbol"
                      aria-hidden="true"
                    >
                      →
                    </span>
                    <div>
                      <strong>Output</strong>
                      <p>{step.output}</p>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}
          <p className="curriculum-prose">{block.interpretation}</p>
        </>
      )}
      {block.whatIf && <Calculator model={block.whatIf} />}
    </>
  );
}

function LabReferences({
  artifact,
}: {
  artifact: NonNullable<Extract<Block, { kind: "lab" }>["referenceMatrices"]>;
}) {
  const [copyStatus, setCopyStatus] = useState("");
  const json = JSON.stringify(artifact, null, 2);
  return (
    <section className="curriculum-lab-reference">
      <h5>Verified reference matrices</h5>
      <p className="curriculum-meta">
        These are the exact computed outputs from the worked examples, not
        measured benchmark results. Save as <code>reference.json</code> beside
        your lab code if it expects this file.
      </p>
      <div className="curriculum-actions">
        <button
          type="button"
          className="quiet"
          onClick={() => {
            if (!navigator.clipboard) {
              setCopyStatus("Open the JSON below and select it to copy.");
              return;
            }
            void navigator.clipboard
              .writeText(json)
              .then(() => setCopyStatus("Copied reference JSON"))
              .catch(() =>
                setCopyStatus("Open the JSON below and select it to copy."),
              );
          }}
        >
          Copy reference JSON
        </button>
        <button
          type="button"
          className="quiet"
          onClick={() => {
            const url = URL.createObjectURL(
              new Blob([json], { type: "application/json" }),
            );
            const anchor = document.createElement("a");
            anchor.href = url;
            anchor.download = "reference.json";
            anchor.click();
            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
          }}
        >
          Download reference.json
        </button>
        {copyStatus && <small role="status">{copyStatus}</small>}
      </div>
      <details className="curriculum-code">
        <summary>
          View exact reference JSON ({artifact.rows.length} matrices)
        </summary>
        <pre>
          <code>{json}</code>
        </pre>
      </details>
    </section>
  );
}

function Lab({ block }: { block: Extract<Block, { kind: "lab" }> }) {
  const [copyStatus, setCopyStatus] = useState("");
  return (
    <>
      <ol className="curriculum-lab-steps">
        {block.steps.map((step, index) => (
          <li key={index}>{step}</li>
        ))}
      </ol>
      {block.referenceMatrices && (
        <LabReferences artifact={block.referenceMatrices} />
      )}
      {block.code && (
        <div className="curriculum-code">
          <div className="curriculum-actions">
            <span>{block.code.language} · run in your own environment</span>
            <button
              type="button"
              className="quiet"
              onClick={() => {
                if (!navigator.clipboard) {
                  setCopyStatus("Select the code to copy it.");
                  return;
                }
                const source = block.code?.source;
                if (source)
                  void navigator.clipboard
                    .writeText(source)
                    .then(() => setCopyStatus("Copied"))
                    .catch(() => setCopyStatus("Select the code to copy it."));
              }}
            >
              Copy code
            </button>
          </div>
          {copyStatus && <small role="status">{copyStatus}</small>}
          <pre>
            <code>{block.code.source}</code>
          </pre>
        </div>
      )}
      <details className="curriculum-observe">
        <summary>Compare your results</summary>
        <p>
          <strong>Expected observation:</strong> {block.expectedObservation}
        </p>
        <p>
          <strong>Success condition:</strong> {block.successCondition}
        </p>
      </details>
    </>
  );
}

const blockLabels: Record<Block["kind"], string> = {
  explanation: "Understand",
  mechanism: "Visualize the mechanism",
  "worked-example": "Work through an example",
  lab: "Try a practical exercise",
  reflection: "Connect the idea",
};

function LessonBlock({
  block,
  sources,
}: {
  block: Block;
  sources: readonly Source[];
}) {
  const [reflection, setReflection] = useState("");
  const reflectionId = useId();
  return (
    <article className="curriculum-block">
      <p className="curriculum-kicker">
        {blockLabels[block.kind]} · {block.minutes} min
      </p>
      <h4>{block.title}</h4>
      <p className="curriculum-prose">{block.body}</p>
      {block.kind === "mechanism" && (
        <Mechanism block={block} sources={sources} />
      )}
      {block.kind === "worked-example" && <WorkedExample block={block} />}
      {block.kind === "lab" && <Lab block={block} />}
      {block.kind === "reflection" && (
        <div className="curriculum-practice">
          <label htmlFor={reflectionId}>{block.question}</label>
          <textarea
            id={reflectionId}
            value={reflection}
            onChange={(event) => setReflection(event.target.value)}
            placeholder="Describe it in your own words…"
          />
          <p className="muted">
            Scratch space only. Not submitted or counted toward mastery.
          </p>
        </div>
      )}
      <Sources ids={block.sourceIds} sources={sources} />
    </article>
  );
}

export default function CurriculumLesson({
  lesson,
  approved,
  onChooseStudy,
}: {
  lesson: LessonPublicView;
  approved: boolean;
  onChooseStudy?: () => void;
}) {
  return (
    <section
      className="curriculum-lesson"
      aria-labelledby="curriculum-lesson-heading"
    >
      <div className="curriculum-lesson-head">
        <p className="curriculum-kicker">
          {approved
            ? "Owner-approved study session"
            : "Lesson draft · not yet approved"}
        </p>
        <h3 id="curriculum-lesson-heading" tabIndex={-1}>
          {lesson.session.title}
        </h3>
        {onChooseStudy && (
          <button
            type="button"
            className="quiet curriculum-back-to-study"
            onClick={onChooseStudy}
          >
            Back to day and unit list
          </button>
        )}
        <p className="curriculum-prose">{lesson.promise}</p>
        <span className="badge">{lesson.session.minutes} minutes</span>
        <details className="curriculum-assumptions">
          <summary>Session promise and preparation</summary>
          <ul>
            {lesson.session.criteria.map((criterion) => (
              <li key={criterion.id}>{criterion.description}</li>
            ))}
          </ul>
          {lesson.session.preparation.length > 0 && (
            <>
              <p>
                <strong>Before starting</strong>
              </p>
              <ul>
                {lesson.session.preparation.map((item, index) => (
                  <li key={index}>{item}</li>
                ))}
              </ul>
            </>
          )}
        </details>
      </div>
      {lesson.blocks.map((block) => (
        <LessonBlock
          key={`${lesson.revision}-${block.id}`}
          block={block}
          sources={lesson.sources}
        />
      ))}
    </section>
  );
}
