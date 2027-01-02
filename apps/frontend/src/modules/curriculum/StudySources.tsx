import { useEffect, useState } from "react";
import {
  AcquisitionUrl,
  AcquisitionInput,
  type AcquisitionResult,
  DocumentFormat,
} from "@baymax/contracts/knowledge-opportunities";
import type { SessionResearchPacket } from "@baymax/contracts/knowledge-opportunities/session-research";

type Criterion = SessionResearchPacket["criteria"][number];
type Resource = Criterion["resources"][number];

function AcquireSource({
  resource,
  busy,
  result,
  onAcquire,
}: {
  resource: Resource;
  busy: boolean;
  result?: AcquisitionResult;
  onAcquire: (input: AcquisitionInput) => void;
}) {
  const safe = AcquisitionUrl.safeParse(resource.url);
  const [format, setFormat] = useState<DocumentFormat>(() => {
    try {
      return new URL(resource.url).pathname.toLowerCase().endsWith(".pdf")
        ? "pdf"
        : "html";
    } catch {
      return "html";
    }
  });
  const [attested, setAttested] = useState(false);
  if (!safe.success)
    return (
      <p className="curriculum-meta">
        This lead is not a credential-free public HTTPS document URL. Direct
        acquisition is unavailable.
      </p>
    );
  const acquired =
    result?.outcome === "acquired" || result?.outcome === "unchanged";
  return (
    <details className="curriculum-query-plan">
      <summary>
        {acquired ? "Source text available" : "Acquire permitted source text"}
      </summary>
      <p className="curriculum-meta">
        This sends a request to the exact source URL shown above and, if
        accepted, retains extracted text in your private Baymax corpus. A public
        URL alone does not establish rights to retain its contents.
      </p>
      <label>
        Document format
        <select
          disabled={busy || acquired}
          value={format}
          onChange={(event) =>
            setFormat(DocumentFormat.parse(event.target.value))
          }
        >
          <option value="html">Web page (HTML)</option>
          <option value="pdf">PDF document</option>
        </select>
      </label>
      <label className="curriculum-consent">
        <input
          type="checkbox"
          checked={attested}
          disabled={busy || acquired}
          onChange={(event) => setAttested(event.target.checked)}
        />
        <span>
          I have checked that I am permitted to fetch and retain this document's
          text for private study, and authorize this exact acquisition.
        </span>
      </label>
      <button
        className="quiet"
        type="button"
        disabled={busy || !attested || acquired}
        onClick={() =>
          onAcquire(
            AcquisitionInput.parse({
              documentId: resource.documentId,
              documentVersion: resource.documentVersion,
              url: safe.data,
              format,
              permission: {
                basis: "owner-authorized-private-use",
                attested: true,
              },
              consent: true,
            }),
          )
        }
      >
        Fetch permitted source text
      </button>
      {result && (
        <p role="status" className="curriculum-meta">
          Acquisition: {result.outcome}
          {result.reason ? ` · ${result.reason.replaceAll("-", " ")}` : ""}
          {result.quality
            ? ` · ${result.quality.retainedTextCharacters} text characters retained`
            : ""}
          .
          {acquired &&
            " Re-preview source searches to refresh candidate matches; this is not verified instructional evidence yet."}
        </p>
      )}
    </details>
  );
}

function ResourceList({
  criterion,
  busy,
  acquisitions,
  onAcquire,
}: {
  criterion: Criterion;
  busy: boolean;
  acquisitions: Record<string, AcquisitionResult>;
  onAcquire: (input: AcquisitionInput) => void;
}) {
  if (!criterion.resources.length) return null;
  return (
    <details>
      <summary>
        Inspect {criterion.resources.length} candidate resources
      </summary>
      <ol className="curriculum-sources">
        {criterion.resources.map((resource) => (
          <li key={`${resource.documentId}-${resource.documentVersion}`}>
            <strong>{resource.title}</strong> ·{" "}
            <span className="badge">
              {resource.kind === "lead"
                ? "Discovery lead only"
                : "Candidate evidence · unverified"}
            </span>
            {/^https?:\/\//i.test(resource.url) && (
              <p>
                <a
                  href={resource.url}
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  Open source ↗
                </a>
              </p>
            )}
            {resource.kind === "candidate" ? (
              <details>
                <summary>Matched excerpts</summary>
                {resource.passages.map((passage, index) => (
                  <blockquote key={index}>{passage.text}</blockquote>
                ))}
              </details>
            ) : (
              <>
                <p className="curriculum-meta">
                  Not evidence: {resource.reason.replaceAll("-", " ")}
                </p>
                <AcquireSource
                  resource={resource}
                  busy={busy}
                  result={
                    acquisitions[
                      `${resource.documentId}/${resource.documentVersion}`
                    ]
                  }
                  onAcquire={onAcquire}
                />
              </>
            )}
          </li>
        ))}
      </ol>
    </details>
  );
}

export default function StudySources({
  packet,
  busy,
  onApprove,
  executed,
  acquisitions,
  onAcquire,
}: {
  packet: SessionResearchPacket;
  busy: boolean;
  onApprove: (criterionIds: string[]) => void;
  executed: boolean;
  acquisitions: Record<string, AcquisitionResult>;
  onAcquire: (input: AcquisitionInput) => void;
}) {
  const [approved, setApproved] = useState<Set<string>>(new Set());
  useEffect(() => setApproved(new Set()), [packet]);
  const pending = executed
    ? []
    : packet.criteria.filter(
        (criterion) =>
          criterion.plan && criterion.plan.steps.length > 0 && !criterion.run,
      );
  const candidates = packet.criteria.reduce(
    (sum, criterion) =>
      sum + criterion.resources.filter((r) => r.kind === "candidate").length,
    0,
  );
  const leads = packet.criteria.reduce(
    (sum, criterion) =>
      sum + criterion.resources.filter((r) => r.kind === "lead").length,
    0,
  );
  return (
    <div
      className="curriculum-surface"
      aria-labelledby="curriculum-research-heading"
    >
      <p className="curriculum-kicker">Research for this study day</p>
      <h4 id="curriculum-research-heading">
        {executed ? "Source discovery results" : "Source search preview"}
      </h4>
      <p className="muted">
        {candidates} candidate matches · {leads} discovery leads. A matched
        result is not proof that an instructional claim is correct.
      </p>
      {packet.criteria.map((criterion) => (
        <article
          className="curriculum-source-criterion"
          key={criterion.criterionId}
        >
          <p className="curriculum-meta">
            {criterion.resourceNeed.replaceAll("-", " ")}
          </p>
          <strong>{criterion.question}</strong>
          <p className="curriculum-meta">
            {criterion.status.replaceAll("-", " ")} ·{" "}
            {criterion.reason.replaceAll("-", " ")}
          </p>
          {!executed &&
            criterion.plan &&
            criterion.plan.steps.length > 0 &&
            !criterion.run && (
              <div className="curriculum-query-plan">
                <label className="curriculum-consent">
                  <input
                    type="checkbox"
                    disabled={busy}
                    checked={approved.has(criterion.criterionId)}
                    onChange={(event) => {
                      const checked = event.target.checked;
                      setApproved((current) => {
                        const next = new Set(current);
                        if (checked) next.add(criterion.criterionId);
                        else next.delete(criterion.criterionId);
                        return next;
                      });
                    }}
                  />
                  <span>
                    Approve these public provider requests (
                    {criterion.plan.plannedCalls} planned calls)
                  </span>
                </label>
                <ul>
                  {criterion.plan.steps.map((step) => (
                    <li key={step.id}>
                      <strong>{step.provider}</strong> · {step.capability}
                      <pre>
                        {step.operation.kind === "search"
                          ? step.operation.query
                          : JSON.stringify(step.operation.request, null, 2)}
                      </pre>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          {executed && criterion.plan && !criterion.run && (
            <p className="curriculum-meta">
              Not executed in this approval. Preview source searches again to
              request another plan.
            </p>
          )}
          {criterion.run && (
            <p className="curriculum-meta">
              Provider run: {criterion.run.status} · {criterion.run.actualCalls}{" "}
              calls · {criterion.run.sufficiency.replaceAll("-", " ")}
            </p>
          )}
          {criterion.limitations.length > 0 && (
            <ul className="curriculum-meta">
              {criterion.limitations.map((limit, index) => (
                <li key={index}>{limit}</li>
              ))}
            </ul>
          )}
          <ResourceList
            criterion={criterion}
            busy={busy}
            acquisitions={acquisitions}
            onAcquire={onAcquire}
          />
        </article>
      ))}
      {pending.length > 0 && (
        <div className="curriculum-actions">
          <button
            type="button"
            disabled={busy || approved.size === 0}
            onClick={() =>
              onApprove(
                pending
                  .filter((c) => approved.has(c.criterionId))
                  .map((c) => c.criterionId),
              )
            }
          >
            Run {approved.size || "selected"} approved search
            {approved.size === 1 ? "" : "es"}
          </button>
          <small>Only the checked public requests will run.</small>
        </div>
      )}
    </div>
  );
}
