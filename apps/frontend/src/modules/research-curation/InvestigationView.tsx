import type { Investigation } from "@baymax/contracts/research-curation";
export default function InvestigationView({
  investigation,
}: {
  investigation: Investigation;
}) {
  const { run, brief, results } = investigation;
  return (
    <div>
      <h3>Research investigation</h3>
      <p>
        {run.opportunity.title} · {run.status} · {run.usage.maxDocuments}/
        {run.budget.maxDocuments} document slots reserved
      </p>
      {brief && (
        <>
          <p>
            Planner: {brief.planner}. Retrieved material is not yet verified.
          </p>
          <ul>
            {brief.plan.questions.map((question) => {
              const result = results.find(
                (item) => item.questionId === question.id,
              );
              return (
                <li key={question.id}>
                  <strong>{question.question}</strong> ·{" "}
                  {result?.status ?? "pending"}
                  {result?.reason && <p>{result.reason}</p>}
                  {result?.documents.map((item) => (
                    <p key={item.document.id}>
                      <a
                        href={item.document.content.canonicalUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {item.document.content.title}
                      </a>{" "}
                      · version {item.document.version}
                    </p>
                  ))}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
