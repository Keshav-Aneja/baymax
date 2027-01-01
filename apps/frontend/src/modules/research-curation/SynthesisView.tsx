import type { CanonicalSynthesis } from "@baymax/contracts/research-curation";
export default function SynthesisView({
  synthesis,
}: {
  synthesis: CanonicalSynthesis;
}) {
  return (
    <div>
      <h3>Cross-source synthesis</h3>
      <p>
        Post-research score{" "}
        {Math.round(synthesis.postRanking.overallScore * 100)}% ·{" "}
        {synthesis.relationships.length} relationships ·{" "}
        {synthesis.unresolvedClaimIds.length} unresolved claim(s)
      </p>
      <ul>
        {synthesis.findings.map((finding) => (
          <li key={finding.id}>
            <strong>{finding.kind.replaceAll("_", " ")}</strong> ·{" "}
            {finding.epistemicStatus.replaceAll("_", " ")}
            <p>{finding.text}</p>
            <p className="muted">{finding.limitations.join(" ")}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
