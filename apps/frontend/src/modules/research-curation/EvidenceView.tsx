import type { EvidenceBundle } from "@baymax/contracts/research-curation";
export default function EvidenceView({ bundle }: { bundle: EvidenceBundle }) {
  return (
    <div>
      <h3>Evidence review</h3>
      <p>
        {bundle.claims.length} claims · {bundle.atoms.length} knowledge atoms ·{" "}
        {Math.round(bundle.evidenceCoverage * 100)}% exact attribution coverage
      </p>
      <p className="muted">
        Source attribution is not independent factual verification. Opinions,
        hypotheses, and disputes remain distinct.
      </p>
      <ul>
        {bundle.claims.map((claim) => {
          const assessment = bundle.assessments.find(
            (item) => item.claimId === claim.id,
          );
          const refs = bundle.references.filter(
            (ref) => ref.claimId === claim.id,
          );
          return (
            <li key={claim.id}>
              <strong>{claim.statement}</strong> ·{" "}
              {assessment?.status ?? "unassessed"} · {claim.kind}
              {refs.map((ref) => {
                const passage = bundle.passages.find(
                  (p) => p.id === ref.passageId,
                );
                return passage ? (
                  <p key={ref.id}>
                    {ref.relationship}:{" "}
                    <a
                      href={passage.canonicalUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      source version {passage.documentVersion}
                    </a>{" "}
                    · “{passage.text}”
                  </p>
                ) : null;
              })}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
