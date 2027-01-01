import type { KnowledgePackage } from "@baymax/contracts/research-curation";
export default function KnowledgePackageView({
  value,
}: {
  value: KnowledgePackage;
}) {
  return (
    <div>
      <h3>Curated knowledge package</h3>
      <p>
        {value.quality} · {value.estimatedMinutes} / {value.maxMinutes} minutes
        · profile v{value.profileVersion}
      </p>
      <ol>
        {value.sequence.map(({ atom, passages, personalizationReasons }) => (
          <li key={atom.id}>
            <strong>{atom.type}</strong>
            <p>{atom.canonicalExplanation}</p>
            <p className="muted">{personalizationReasons.join(" · ")}</p>
            <ul>
              {passages.map((p) => (
                <li key={p.id}>
                  <a href={p.canonicalUrl} rel="noreferrer" target="_blank">
                    Source v{p.documentVersion}
                  </a>
                  : {p.text}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
      <p>{value.limitations.join(" ")}</p>
      {value.openQuestions.length > 0 && (
        <>
          <h4>Open questions</h4>
          <ul>
            {value.openQuestions.map((question) => (
              <li key={question}>{question}</li>
            ))}
          </ul>
        </>
      )}
      <p>
        {value.decisions.filter((d) => d.outcome !== "selected").length}{" "}
        deferred or excluded decisions.
      </p>
    </div>
  );
}
