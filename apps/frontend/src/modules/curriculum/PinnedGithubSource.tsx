import { useRef, useState, type FormEvent } from "react";
import {
  GithubRawDocumentRequest,
  GithubDocumentResult,
} from "@baymax/contracts/knowledge-opportunities/session-research";
import { request } from "../../services/api.service";

type Licence = GithubRawDocumentRequest["expectedLicense"];
type PinnedAddress = Pick<
  GithubRawDocumentRequest,
  "repository" | "commitSha" | "path"
> & { firstLine?: string; lastLine?: string };

function pinnedAddress(value: string): PinnedAddress | undefined {
  try {
    const url = new URL(value.trim());
    if (
      url.protocol !== "https:" ||
      url.hostname !== "github.com" ||
      url.port ||
      url.username ||
      url.password ||
      url.search
    )
      return undefined;
    const parts = url.pathname.slice(1).split("/").map(decodeURIComponent);
    const [owner, repo, kind, commit, ...file] = parts;
    if (
      !owner ||
      !repo ||
      kind !== "blob" ||
      !commit ||
      !/^[a-fA-F0-9]{40}$/.test(commit) ||
      !file.length ||
      parts.some((part) => part.includes("/") || part === "." || part === "..")
    )
      return undefined;
    const anchor = url.hash
      ? /^#L([1-9]\d*)(?:-L?([1-9]\d*))?$/.exec(url.hash)
      : undefined;
    if (url.hash && !anchor) return undefined;
    return {
      repository: `${owner}/${repo}`,
      commitSha: commit.toLowerCase(),
      path: file.join("/"),
      ...(anchor?.[1]
        ? { firstLine: anchor[1], lastLine: anchor[2] ?? anchor[1] }
        : {}),
    };
  } catch {
    return undefined;
  }
}

/** Deliberate, owner-scoped source import; the URL is never fetched on paste. */
export default function PinnedGithubSource({
  token,
  disabled,
  perform,
  onImported,
}: {
  token: string;
  disabled: boolean;
  perform: (label: string, task: () => Promise<void>) => Promise<void>;
  onImported: () => void;
}) {
  const [url, setUrl] = useState("");
  const [first, setFirst] = useState("1");
  const [last, setLast] = useState("40");
  const [license, setLicense] = useState<Licence | "">("");
  const [digest, setDigest] = useState("");
  const [attested, setAttested] = useState(false);
  const [result, setResult] = useState<GithubDocumentResult>();
  const pending = useRef<GithubRawDocumentRequest | undefined>(undefined);
  const address = pinnedAddress(url);
  const candidate =
    address && license && attested
      ? GithubRawDocumentRequest.safeParse({
          requestId: "preview",
          repository: address.repository,
          commitSha: address.commitSha,
          path: address.path,
          firstLine: Number(first),
          lastLine: Number(last),
          expectedLicense: license,
          ...(digest.trim()
            ? { expectedSha256: digest.trim().toLowerCase() }
            : {}),
          permission: {
            basis: "owner-authorized-private-use",
            attested: true,
            licenseAppliesToFile: true,
          },
          consent: true,
        })
      : undefined;

  function changed() {
    setAttested(false);
    pending.current = undefined;
    setResult(undefined);
  }
  function paste(value: string) {
    changed();
    setUrl(value);
    const parsed = pinnedAddress(value);
    setFirst(parsed?.firstLine ?? "1");
    setLast(parsed?.lastLine ?? "40");
  }
  async function ingest(event: FormEvent) {
    event.preventDefault();
    if (!candidate?.success || disabled) return;
    pending.current ??= GithubRawDocumentRequest.parse({
      ...candidate.data,
      requestId: crypto.randomUUID(),
    });
    const payload = pending.current;
    await perform(
      "Checking the pinned license and importing only the selected source lines…",
      async () => {
        const receipt = GithubDocumentResult.parse(
          await request(
            token,
            "/knowledge/session-research/github-raw-document",
            payload,
          ),
        );
        setResult(receipt);
        pending.current = undefined;
        if (receipt.status === "imported" || receipt.status === "unchanged")
          onImported();
        else setAttested(false);
      },
    );
  }
  const complete =
    result?.status === "imported" || result?.status === "unchanged";
  return (
    <details className="curriculum-surface">
      <summary>Add a known open-licensed GitHub document</summary>
      <p className="muted">
        Use a public Markdown or text file pinned to a full 40-character commit,
        not a moving branch. Choose at most 200 lines. Baymax checks the
        repository license and preserves its source location. Nothing is fetched
        on paste.
      </p>
      <form className="curriculum-form" onSubmit={ingest}>
        <label>
          GitHub file URL
          <input
            type="url"
            required
            value={url}
            disabled={disabled}
            onChange={(event) => paste(event.target.value)}
            placeholder="https://github.com/owner/repo/blob/<commit>/docs/guide.md#L1-L40"
          />
        </label>
        {url.trim() && !address && (
          <p className="curriculum-meta" role="status">
            Enter a credential-free github.com/blob URL with a full commit hash
            and optional #L1-L40 range.
          </p>
        )}
        {address && (
          <p className="curriculum-meta">
            {address.repository} · commit {address.commitSha} · {address.path}
          </p>
        )}
        <div className="curriculum-form-grid">
          <label>
            First line
            <input
              type="number"
              min={1}
              max={10000}
              step={1}
              required
              value={first}
              disabled={disabled}
              onChange={(event) => {
                changed();
                setFirst(event.target.value);
              }}
            />
          </label>
          <label>
            Last line
            <input
              type="number"
              min={1}
              max={10000}
              step={1}
              required
              value={last}
              disabled={disabled}
              onChange={(event) => {
                changed();
                setLast(event.target.value);
              }}
            />
          </label>
          <label>
            Expected open license
            <select
              required
              value={license}
              disabled={disabled}
              onChange={(event) => {
                changed();
                const value = event.target.value;
                setLicense(
                  value === "MIT" ||
                    value === "Apache-2.0" ||
                    value === "BSD-3-Clause"
                    ? value
                    : "",
                );
              }}
            >
              <option value="">Choose license</option>
              <option value="Apache-2.0">Apache-2.0</option>
              <option value="MIT">MIT</option>
              <option value="BSD-3-Clause">BSD-3-Clause</option>
            </select>
          </label>
        </div>
        <label>
          File SHA-256 (optional, if known)
          <input
            value={digest}
            maxLength={64}
            disabled={disabled}
            onChange={(event) => {
              changed();
              setDigest(event.target.value);
            }}
            placeholder="64 hexadecimal characters"
          />
        </label>
        <label className="curriculum-consent">
          <input
            type="checkbox"
            checked={attested}
            disabled={disabled || complete}
            onChange={(event) => {
              setAttested(event.target.checked);
              pending.current = undefined;
            }}
          />
          <span>
            I verified that the selected license applies to this exact file and
            permits my private educational use. I authorize fetching the file
            and license at this pinned commit and retaining the selected lines
            in my private Baymax corpus.
          </span>
        </label>
        {candidate && !candidate.success && (
          <p className="curriculum-meta" role="status">
            {candidate.error.issues[0]?.message ??
              "Select a valid pinned file and line range."}
          </p>
        )}
        <button disabled={disabled || !candidate?.success || complete}>
          {pending.current
            ? "Retry same document import"
            : "Import selected source lines"}
        </button>
      </form>
      {result && (
        <div className="curriculum-feedback" role="status">
          <strong>Import: {result.status}</strong>
          {(result.status === "imported" || result.status === "unchanged") && (
            <>
              <p>
                Document {result.documentId} · version {result.documentVersion}{" "}
                · {result.locator.license} · lines {result.locator.firstLine}–
                {result.locator.lastLine}
              </p>
              <p>
                Source ready for candidate review. Re-preview source searches
                explicitly to use the current local corpus.
              </p>
              {result.locator.url.startsWith("https://github.com/") && (
                <a
                  href={result.locator.url}
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  Open exact pinned source ↗
                </a>
              )}
            </>
          )}
          <ul>
            {result.executions.map((execution) => (
              <li key={execution.id}>
                {execution.provider}: {execution.status}
                {execution.reason ? ` · ${execution.reason}` : ""}
              </li>
            ))}
          </ul>
        </div>
      )}
    </details>
  );
}
