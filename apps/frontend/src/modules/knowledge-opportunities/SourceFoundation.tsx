import {
  validateSource,
  validateSources,
  validateDocuments,
} from "./services/source.validators";
import { useState, type FormEvent } from "react";
import type {
  Document,
  Source,
  SourceInput,
} from "@baymax/contracts/knowledge-opportunities";

interface Props {
  request: (path: string, body?: unknown) => Promise<unknown>;
}

export default function SourceFoundation({ request }: Props) {
  const [sources, setSources] = useState<Source[]>([]);
  const [documents, setDocuments] = useState<Document[]>([]);
  const [kind, setKind] = useState<SourceInput["kind"]>("manual");
  const [name, setName] = useState("");
  const [endpoint, setEndpoint] = useState("");
  const [selected, setSelected] = useState("");
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function refresh() {
    const [s, d] = await Promise.all([
      request("/knowledge/sources"),
      request("/knowledge/documents"),
    ]);
    setSources(validateSources(s));
    setDocuments(validateDocuments(d));
  }
  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    setStatus("");
    try {
      await work();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Discovery request failed",
      );
    } finally {
      setBusy(false);
    }
  }
  function register(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      const data =
        kind === "rss"
          ? { name, kind, endpoint, access: "public" }
          : kind === "manual"
            ? { name, kind, access: "private" }
            : { name, kind, query: endpoint, access: "public" };
      const source = validateSource(await request("/knowledge/sources", data));
      setSelected(source.id);
      await refresh();
      setStatus("Source registered.");
    });
  }
  function importDocument(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      await request("/knowledge/imports", {
        sourceId: selected,
        document: {
          title,
          canonicalUrl: url,
          type: "article",
          access: "private",
        },
      });
      await refresh();
      setStatus("Document imported.");
    });
  }
  return (
    <section className="panel">
      <h2>Discovery and planning · Sources</h2>
      <p className="muted">
        Register information sources or import a private document reference. No
        automatic scraping of X.
      </p>
      {status && <p role="status">{status}</p>}
      {error && <p role="alert">{error}</p>}
      <button
        type="button"
        className="quiet"
        onClick={() => void run(refresh)}
        disabled={busy}
      >
        Refresh sources
      </button>
      <form onSubmit={register}>
        <label htmlFor="knowledge-source-name">Source name</label>
        <input
          id="knowledge-source-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
        <label htmlFor="knowledge-source-kind">Source type</label>
        <select
          id="knowledge-source-kind"
          value={kind}
          onChange={(e) => {
            const value = e.target.value;
            if (
              value === "manual" ||
              value === "rss" ||
              value === "crossref" ||
              value === "arxiv"
            )
              setKind(value);
          }}
        >
          <option value="manual">Manual import</option>
          <option value="rss">RSS or Atom feed</option>
          <option value="crossref">Crossref query</option>
          <option value="arxiv">arXiv query</option>
        </select>
        {kind !== "manual" && (
          <>
            <label htmlFor="knowledge-source-endpoint">
              {kind === "rss" ? "Feed URL" : "Search query"}
            </label>
            <input
              id="knowledge-source-endpoint"
              value={endpoint}
              onChange={(e) => setEndpoint(e.target.value)}
              required
            />
          </>
        )}
        <button disabled={busy}>Register source</button>
      </form>
      {sources.length > 0 && (
        <>
          <label htmlFor="knowledge-source-selected">Select source</label>
          <select
            id="knowledge-source-selected"
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
          >
            <option value="">Choose a source</option>
            {sources.map((s) => (
              <option key={s.id} value={s.id}>
                {s.definition.name}
              </option>
            ))}
          </select>
          {sources.find((s) => s.id === selected)?.definition.kind ===
          "manual" ? (
            <form onSubmit={importDocument}>
              <label htmlFor="knowledge-document-title">Document title</label>
              <input
                id="knowledge-document-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
              <label htmlFor="knowledge-document-url">Document URL</label>
              <input
                id="knowledge-document-url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                required
              />
              <button disabled={busy}>Import document</button>
            </form>
          ) : (
            <button
              disabled={!selected || busy}
              onClick={() =>
                void run(async () => {
                  await request("/knowledge/sources/" + selected + "/sync", {});
                  await refresh();
                  setStatus("Source synchronized.");
                })
              }
            >
              Sync source
            </button>
          )}
        </>
      )}
      <h3>Document catalog</h3>
      <ul>
        {documents.map((document) => (
          <li key={document.id}>
            {document.content.title} · v{document.version}
          </li>
        ))}
      </ul>
    </section>
  );
}
