import { useRef, useState, type FormEvent } from "react";
import {
  CurriculumBindEnvironment,
  CurriculumRevision,
  LearningEnvironmentSelection,
} from "@baymax/contracts/knowledge-opportunities/curriculum";
import { request } from "../../services/api.service";

type SetupStatus = LearningEnvironmentSelection["setup"]["status"];
const setupLabels: Record<SetupStatus, string> = {
  planned: "Planned, not verified",
  "observed-ready": "Owner reported ready",
  "observed-blocked": "Owner reported blocked",
};
function localDateTime(iso: string) {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16);
}

/** Environment authority is always explicitly provided by the owner. It is not a model guess. */
export default function CurriculumEnvironment({
  revision,
  token,
  disabled,
  perform,
  onRevisionChanged,
}: {
  revision: CurriculumRevision;
  token: string;
  disabled: boolean;
  perform: (label: string, action: () => Promise<void>) => Promise<void>;
  onRevisionChanged: (value: CurriculumRevision) => void;
}) {
  const binding = revision.draft.learningEnvironment;
  const current = binding?.selection;
  const [tool, setTool] = useState(current?.tool ?? "");
  const [runtime, setRuntime] = useState(current?.runtime ?? "");
  const [artifactId, setArtifactId] = useState(current?.artifactId ?? "");
  const [artifactVersion, setArtifactVersion] = useState(
    current?.artifactVersion ?? "",
  );
  const [constraints, setConstraints] = useState(
    current?.constraints.join("\n") ?? "",
  );
  const [setup, setSetup] = useState<SetupStatus>(
    current?.setup.status ?? "planned",
  );
  const [observation, setObservation] = useState(
    current?.setup.status && current.setup.status !== "planned"
      ? current.setup.observation
      : "",
  );
  const [observedAt, setObservedAt] = useState(
    current?.setup.status && current.setup.status !== "planned"
      ? localDateTime(current.setup.observedAt)
      : "",
  );
  const [consent, setConsent] = useState(false);
  const pending = useRef<{ fingerprint: string; key: string } | undefined>(
    undefined,
  );

  async function save(selection: LearningEnvironmentSelection | null) {
    if (!consent || disabled) return;
    await perform(
      "Saving the owner-selected setup as a new curriculum revision…",
      async () => {
        const fingerprint = JSON.stringify(selection);
        if (pending.current?.fingerprint !== fingerprint)
          pending.current = { fingerprint, key: crypto.randomUUID() };
        const input = CurriculumBindEnvironment.parse({
          expectedRevision: revision.revision,
          idempotencyKey: pending.current.key,
          selection,
          learnerConsent: true,
        });
        const next = CurriculumRevision.parse(
          await request(
            token,
            "/knowledge/curricula/" +
              encodeURIComponent(revision.curriculumId) +
              "/environment",
            input,
          ),
        );
        if (
          next.curriculumId !== revision.curriculumId ||
          next.revision !== revision.revision + 1 ||
          JSON.stringify(next.draft.learningEnvironment?.selection ?? null) !==
            JSON.stringify(input.selection)
        )
          throw new Error(
            "The server did not bind the exact selected environment to the next revision.",
          );
        onRevisionChanged(next);
      },
    );
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!consent || disabled) return;
    const selection = LearningEnvironmentSelection.safeParse({
      tool,
      runtime,
      artifactId,
      ...(artifactVersion.trim() ? { artifactVersion } : {}),
      constraints: constraints
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean),
      setup:
        setup === "planned"
          ? { status: setup }
          : {
              status: setup,
              observation,
              observedAt:
                current?.setup.status !== undefined &&
                current.setup.status !== "planned" &&
                observedAt === localDateTime(current.setup.observedAt)
                  ? current.setup.observedAt
                  : observedAt &&
                      Number.isFinite(new Date(observedAt).getTime())
                    ? new Date(observedAt).toISOString()
                    : "",
            },
      learnerConsent: true,
    });
    if (!selection.success) {
      await perform("Checking environment selection…", async () => {
        throw new Error(
          selection.error.issues
            .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
            .join("; "),
        );
      });
      return;
    }
    await save(selection.data);
  }

  return (
    <section
      className="curriculum-surface curriculum-environment"
      aria-labelledby="curriculum-environment-heading"
    >
      <h3 id="curriculum-environment-heading">
        Your practical learning environment
      </h3>
      {current ? (
        <div className="curriculum-environment-current">
          <p>
            <strong>{current.tool}</strong> · {current.runtime}
          </p>
          <p>
            Artifact: {current.artifactId}
            {current.artifactVersion ? ` · ${current.artifactVersion}` : ""}
          </p>
          <p className="curriculum-meta">
            {setupLabels[current.setup.status]} · owner-reported only
          </p>
          {current.setup.status !== "planned" && (
            <p>
              {current.setup.observation}{" "}
              <small>
                ({new Date(current.setup.observedAt).toLocaleString()})
              </small>
            </p>
          )}
          {current.constraints.length > 0 && (
            <ul>
              {current.constraints.map((value, index) => (
                <li key={index}>{value}</li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <p className="curriculum-meta">
          No environment has been selected. Baymax must not infer that a runtime
          or workload is ready.
        </p>
      )}
      <details>
        <summary>
          {current ? "Change or clear my environment" : "Choose my environment"}
        </summary>
        <form
          className="curriculum-form"
          onSubmit={(event) => void submit(event)}
          onChange={() => setConsent(false)}
        >
          <p className="curriculum-meta">
            Describe the environment without API keys, tokens, or other secrets.
          </p>
          <div className="curriculum-environment-grid">
            <label>
              Tool
              <input
                required
                maxLength={160}
                value={tool}
                onChange={(event) => setTool(event.target.value)}
                disabled={disabled}
              />
            </label>
            <label>
              Runtime / environment
              <input
                required
                maxLength={160}
                value={runtime}
                onChange={(event) => setRuntime(event.target.value)}
                disabled={disabled}
              />
            </label>
            <label>
              Artifact or workload identity
              <input
                required
                maxLength={300}
                value={artifactId}
                onChange={(event) => setArtifactId(event.target.value)}
                disabled={disabled}
              />
            </label>
            <label>
              Artifact version (optional)
              <input
                maxLength={160}
                value={artifactVersion}
                onChange={(event) => setArtifactVersion(event.target.value)}
                disabled={disabled}
              />
            </label>
          </div>
          <label>
            Constraints (one per line, up to 12)
            <textarea
              value={constraints}
              maxLength={3611}
              onChange={(event) => setConstraints(event.target.value)}
              disabled={disabled}
            />
          </label>
          <label>
            Setup observation
            <select
              value={setup}
              disabled={disabled}
              onChange={(event) => setSetup(event.target.value as SetupStatus)}
            >
              <option value="planned">Planned, not verified</option>
              <option value="observed-ready">I observed it working</option>
              <option value="observed-blocked">I observed a blocker</option>
            </select>
          </label>
          {setup !== "planned" && (
            <>
              <label>
                What did you personally observe?
                <textarea
                  required
                  maxLength={500}
                  value={observation}
                  onChange={(event) => setObservation(event.target.value)}
                  disabled={disabled}
                />
              </label>
              <label>
                When did you observe it? (your local time)
                <input
                  required
                  type="datetime-local"
                  value={observedAt}
                  onChange={(event) => setObservedAt(event.target.value)}
                  disabled={disabled}
                />
              </label>
            </>
          )}
          <p className="curriculum-warning">
            Saving or clearing your environment creates a new immutable
            curriculum revision. Existing lessons and progress evidence remain
            historical; Baymax must revalidate current lesson artifacts. This
            does not verify runtime readiness or mastery.
          </p>
          <label className="curriculum-consent">
            <input
              type="checkbox"
              checked={consent}
              disabled={disabled}
              onChange={(event) => {
                event.stopPropagation();
                setConsent(event.target.checked);
              }}
            />
            <span>
              I authorize recording this owner-reported selection (or clearing
              it) in a new revision.
            </span>
          </label>
          <div className="curriculum-actions">
            <button type="submit" disabled={disabled || !consent}>
              Save environment selection
            </button>
            {current && (
              <button
                type="button"
                className="quiet"
                disabled={disabled || !consent}
                onClick={() => void save(null)}
              >
                Clear environment selection
              </button>
            )}
          </div>
        </form>
      </details>
    </section>
  );
}
