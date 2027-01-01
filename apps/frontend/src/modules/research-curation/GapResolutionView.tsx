import type { GapReport } from "@baymax/contracts/research-curation";
export default function GapResolutionView({ report }: { report: GapReport }) {
  return (
    <div>
      <h3>Research gap resolution</h3>
      <p>
        {report.quality} · {report.unresolvedGapIds.length} unresolved ·{" "}
        {report.stopReason}
      </p>
      <ul>
        {report.gaps.map((gap) => (
          <li key={gap.id}>
            <strong>
              {gap.type} · {gap.status}
            </strong>{" "}
            — {gap.question}
            <p>
              {gap.resolution ?? "Pending"} · Priority {gap.priority.toFixed(2)}
            </p>
            {gap.followup && (
              <p>
                {gap.followup.atoms.length} new atoms ·{" "}
                {gap.followup.passages.length} source passages
              </p>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
