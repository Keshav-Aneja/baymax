import { useState, type FormEvent } from "react";
import { DiscoveryMatch } from "@baymax/contracts/knowledge-opportunities";
import { validateDiscoveryMatches } from "./services/discovery.validators";
export default function DiscoveryPanel({
  request,
}: {
  request: (path: string, body?: unknown) => Promise<unknown>;
}) {
  const [query, setQuery] = useState(""),
    [hits, setHits] = useState<DiscoveryMatch[]>([]),
    [error, setError] = useState("");
  const [searched, setSearched] = useState(false);
  async function search(event: FormEvent) {
    event.preventDefault();
    setError("");
    try {
      setHits(
        validateDiscoveryMatches(
          await request("/knowledge/discovery/search", { query }),
        ),
      );
      setSearched(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Search failed");
    }
  }
  return (
    <section className="panel">
      <h2>Discover candidate documents</h2>
      <form onSubmit={search}>
        <label htmlFor="discovery-query">Search corpus</label>
        <input
          id="discovery-query"
          required
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button>Search knowledge</button>
      </form>
      {error && <p role="alert">{error}</p>}
      {searched && <p role="status">{hits.length} candidate documents</p>}
      <ul>
        {hits.map((hit) => (
          <li key={hit.document.id}>
            <strong>{hit.document.content.title}</strong>
            <small>
              {" "}
              · {hit.methods.join(", ")} · {hit.sourceIds.length} source(s)
            </small>
          </li>
        ))}
      </ul>
    </section>
  );
}
