import type {
  ResearchCycle,
  ResearchHandoff,
  ResearchEvaluation,
} from "@baymax/contracts/research-curation";
export default function ResearchWorkflowView({
  cycle,
  handoff,
  evaluation,
}: {
  cycle: ResearchCycle | null;
  handoff: ResearchHandoff | null;
  evaluation: ResearchEvaluation | null;
}) {
  return (
    <div>
      <h3>Research workflow</h3>
      {cycle && (
        <>
          <p>
            Cycle {cycle.status} · {cycle.metrics.completedRuns} completed ·{" "}
            {cycle.metrics.selectedAtoms} selected atoms
          </p>
          <p>
            {cycle.metrics.used.maxDocuments} /{" "}
            {cycle.metrics.allocated.maxDocuments} documents ·{" "}
            {cycle.metrics.reusedDocuments} remembered sources ·{" "}
            {cycle.metrics.used.maxTokens} reserved tokens
          </p>
          <p>{cycle.failure}</p>
        </>
      )}
      {handoff && (
        <>
          <h4>Layer 4 handoff</h4>
          <p>
            {handoff.ready
              ? "Qualified package ready for Layer 4"
              : "Handoff blocked"}
          </p>
          <p>{handoff.reasons.join(" · ")}</p>
          {handoff.package && (
            <p>
              {handoff.package.sequence.length} source-qualified atoms ·{" "}
              {handoff.package.estimatedMinutes} minutes
            </p>
          )}
        </>
      )}
      {evaluation && (
        <p>
          {evaluation.completed} / {evaluation.cycles} completed cycles ·{" "}
          {Math.round(evaluation.attributionCoverage * 100)}% exact attribution
          coverage. {evaluation.limitations.join(" ")}
        </p>
      )}
    </div>
  );
}
