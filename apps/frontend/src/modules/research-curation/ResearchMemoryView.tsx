import type {
  MemoryReport,
  PackageFreshness,
} from "@baymax/contracts/research-curation";
export default function ResearchMemoryView({
  report,
  freshness,
}: {
  report: MemoryReport | null;
  freshness: PackageFreshness | null;
}) {
  return (
    <div>
      <h3>Research memory</h3>
      {freshness && (
        <p>
          Package freshness: {freshness.status.replaceAll("_", " ")}{" "}
          {freshness.reasons.join(" · ")}
        </p>
      )}
      {report && (
        <>
          <p>
            {report.privateCount} personal · {report.publicCount} public source
            records
          </p>
          <ul>
            {report.entries.map((entry) => (
              <li key={entry.scope + entry.id + entry.version}>
                <strong>{entry.status.replaceAll("_", " ")}</strong> ·{" "}
                {entry.scope === "public"
                  ? "Public source"
                  : "Personal research"}
                <p>{entry.assertion}</p>
                <p className="muted">
                  Source v{entry.passage.documentVersion} · review by{" "}
                  {entry.reviewAfter.slice(0, 10)}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
