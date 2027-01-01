import { useState } from "react";
import { LearningMode } from "@baymax/contracts/knowledge-opportunities";
import type {
  CanonicalSynthesis,
  EvidenceBundle,
  Investigation,
  GapReport,
  KnowledgePackage,
  MemoryReport,
  PackageFreshness,
  ResearchCycle,
  ResearchHandoff,
  ResearchEvaluation,
  RankingBatch,
  ResearchRun,
} from "@baymax/contracts/research-curation";
import {
  validateRankingResult,
  validateInvestigation,
  validateEvidenceBundle,
  validateSynthesis,
  validateGapReport,
  validateKnowledgePackage,
  validateMemoryReport,
  validatePackageFreshness,
  validateResearchCycle,
  validateResearchCycles,
  validateResearchHandoff,
  validateResearchEvaluation,
  validateRankingBatches,
  validateResearchRuns,
} from "./services/ranking.validators";

import ResearchWorkflowView from "./ResearchWorkflowView";
import ResearchMemoryView from "./ResearchMemoryView";
import KnowledgePackageView from "./KnowledgePackageView";
import GapResolutionView from "./GapResolutionView";
import SynthesisView from "./SynthesisView";
import EvidenceView from "./EvidenceView";
import InvestigationView from "./InvestigationView";
export default function ResearchRankingPanel({
  request,
}: {
  request: (path: string, body?: unknown) => Promise<unknown>;
}) {
  const [mode, setMode] = useState<LearningMode>("mastery");
  const [batch, setBatch] = useState<RankingBatch>();
  const [cycle, setCycle] = useState<ResearchCycle | null>(null);
  const [handoff, setHandoff] = useState<ResearchHandoff | null>(null);
  const [evaluation, setEvaluation] = useState<ResearchEvaluation | null>(null);
  const [memory, setMemory] = useState<MemoryReport | null>(null);
  const [freshness, setFreshness] = useState<PackageFreshness | null>(null);
  const [memoryQuery, setMemoryQuery] = useState("");
  const [knowledgePackage, setKnowledgePackage] =
    useState<KnowledgePackage | null>(null);
  const [gaps, setGaps] = useState<GapReport | null>(null);
  const [synthesis, setSynthesis] = useState<CanonicalSynthesis | null>(null);
  const [evidence, setEvidence] = useState<EvidenceBundle | null>(null);
  const [investigation, setInvestigation] = useState<Investigation>();
  const [runs, setRuns] = useState<ResearchRun[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    setStatus("");
    try {
      await work();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Research request failed",
      );
    } finally {
      setBusy(false);
    }
  }
  async function refresh() {
    const [batches, records, history] = await Promise.all([
      request("/research/rankings"),
      request("/research/runs"),
      request("/research/cycles"),
    ]);
    setBatch(validateRankingBatches(batches)[0]);
    setRuns(validateResearchRuns(records));
    const cycles = validateResearchCycles(history).filter(
      (item) => item.request.mode === "personalized",
    );
    setCycle(cycles.find((item) => item.retryable) ?? cycles[0] ?? null);
  }
  function rank() {
    void run(async () => {
      const result = validateRankingResult(
        await request("/research/rank", {
          mode,
          maxRuns: 5,
          budget: {
            maxDocuments: 20,
            maxIterations: 10,
            maxTokens: 0,
            maxCostMicros: 0,
          },
        }),
      );
      setBatch(result.batch);
      setRuns(validateResearchRuns(await request("/research/runs")));
      setStatus(result.runs.length + " research run(s) allocated.");
    });
  }
  return (
    <section className="panel">
      <h2>Research and curation</h2>
      <p className="muted">
        Rank qualified opportunities before spending research resources.
        Evidence quality is preliminary, not claim verification.
      </p>
      <label>
        Research objective{" "}
        <select
          value={mode}
          onChange={(e) => setMode(LearningMode.parse(e.target.value))}
        >
          {LearningMode.options.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
      </label>
      <button disabled={busy} onClick={rank}>
        Rank research candidates
      </button>
      <button
        className="quiet"
        disabled={busy}
        onClick={() => void run(refresh)}
      >
        Refresh research runs
      </button>
      {status && <p role="status">{status}</p>}
      {error && <p role="alert">{error}</p>}
      {batch && (
        <>
          <p>
            Allocated {batch.allocatedBudget.maxDocuments} documents ·{" "}
            {batch.allocatedBudget.maxIterations} iterations · profile v
            {batch.profileVersion}
          </p>
          <ul>
            {batch.decisions.map((decision) => {
              const record = runs.find(
                (item) => item.opportunity.id === decision.opportunityId,
              );
              return (
                <li key={decision.opportunityId}>
                  <strong>
                    {record?.opportunity.title ?? decision.opportunityId}
                  </strong>{" "}
                  · {Math.round(decision.overallScore * 100)}% ·{" "}
                  {decision.decision} · {decision.researchDepth}
                  <p>{decision.reasons.join(", ")}</p>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <label>
        Memory search{" "}
        <input
          value={memoryQuery}
          onChange={(event) => setMemoryQuery(event.target.value)}
        />
      </label>
      <button
        className="quiet"
        disabled={busy}
        onClick={() =>
          void run(async () => {
            setMemory(
              validateMemoryReport(
                await request("/research/memory/search", {
                  query: memoryQuery,
                  limit: 30,
                }),
              ),
            );
          })
        }
      >
        Search research memory
      </button>
      <button
        disabled={busy}
        onClick={() =>
          void run(async () => {
            const existing = cycle?.retryable ? cycle.request : undefined;
            setCycle(
              validateResearchCycle(
                await request(
                  "/research/cycles",
                  existing ?? {
                    id: crypto.randomUUID(),
                    mode: "personalized",
                    ranking: {
                      mode,
                      maxRuns: 3,
                      budget: {
                        maxDocuments: 12,
                        maxIterations: 6,
                        maxTokens: 0,
                        maxCostMicros: 0,
                      },
                    },
                    maxMinutes: 30,
                  },
                ),
              ),
            );
            await refresh();
          })
        }
      >
        {cycle?.retryable
          ? "Resume research cycle"
          : "Run complete research cycle"}
      </button>
      <button
        className="quiet"
        disabled={busy}
        onClick={() =>
          void run(async () =>
            setEvaluation(
              validateResearchEvaluation(await request("/research/evaluation")),
            ),
          )
        }
      >
        Review research metrics
      </button>
      <h3>Research runs</h3>
      {runs.some((record) => record.status === "curating") && (
        <button
          disabled={busy}
          onClick={() =>
            void run(async () => {
              setKnowledgePackage(
                validateKnowledgePackage(
                  await request("/research/curate", {
                    runIds: runs
                      .filter((record) => record.status === "curating")
                      .slice(0, 20)
                      .map((record) => record.id),
                    maxMinutes: 30,
                  }),
                ),
              );
              await refresh();
            })
          }
        >
          Curate ready research
        </button>
      )}
      <ul>
        {runs.map((record) => (
          <li key={record.id}>
            <strong>{record.opportunity.title}</strong> · {record.status} ·{" "}
            {record.depth}
            {["pending", "planning", "retrieving"].includes(record.status) && (
              <button
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    setInvestigation(
                      validateInvestigation(
                        await request(
                          "/research/runs/" + record.id + "/investigate",
                          { useModel: false },
                        ),
                      ),
                    );
                    await refresh();
                  })
                }
              >
                {" "}
                {record.status === "pending"
                  ? "Start research"
                  : "Resume research"}{" "}
              </button>
            )}
            <button
              className="quiet"
              disabled={busy}
              onClick={() =>
                void run(async () =>
                  setInvestigation(
                    validateInvestigation(
                      await request(
                        "/research/runs/" + record.id + "/investigation",
                      ),
                    ),
                  ),
                )
              }
            >
              Inspect research
            </button>
            {["analyzing", "verifying"].includes(record.status) && (
              <button
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    setEvidence(
                      validateEvidenceBundle(
                        await request(
                          "/research/runs/" + record.id + "/evidence",
                          { useModel: false },
                        ),
                      ),
                    );
                    await refresh();
                  })
                }
              >
                Evaluate evidence
              </button>
            )}
            <button
              className="quiet"
              disabled={busy}
              onClick={() =>
                void run(async () =>
                  setEvidence(
                    validateEvidenceBundle(
                      await request(
                        "/research/runs/" + record.id + "/evidence",
                      ),
                    ),
                  ),
                )
              }
            >
              Inspect evidence
            </button>
            {record.status === "synthesizing" && (
              <button
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    setSynthesis(
                      validateSynthesis(
                        await request(
                          "/research/runs/" + record.id + "/synthesis",
                          { useModel: false },
                        ),
                      ),
                    );
                    await refresh();
                  })
                }
              >
                Build synthesis
              </button>
            )}
            <button
              className="quiet"
              disabled={busy}
              onClick={() =>
                void run(async () =>
                  setSynthesis(
                    validateSynthesis(
                      await request(
                        "/research/runs/" + record.id + "/synthesis",
                      ),
                    ),
                  ),
                )
              }
            >
              Inspect synthesis
            </button>
            {record.status === "checking_gaps" && (
              <button
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    setGaps(
                      validateGapReport(
                        await request(
                          "/research/runs/" + record.id + "/gaps",
                          {},
                        ),
                      ),
                    );
                    await refresh();
                  })
                }
              >
                Resolve research gaps
              </button>
            )}
            <button
              className="quiet"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  setGaps(
                    validateGapReport(
                      await request("/research/runs/" + record.id + "/gaps"),
                    ),
                  );
                })
              }
            >
              Inspect gaps
            </button>
            {record.status === "curating" && (
              <button
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    setKnowledgePackage(
                      validateKnowledgePackage(
                        await request("/research/curate", {
                          runIds: [record.id],
                          maxMinutes: 30,
                        }),
                      ),
                    );
                    await refresh();
                  })
                }
              >
                Curate knowledge
              </button>
            )}
            <button
              className="quiet"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  setKnowledgePackage(
                    validateKnowledgePackage(
                      await request("/research/runs/" + record.id + "/package"),
                    ),
                  );
                })
              }
            >
              Inspect package
            </button>
            {record.status === "completed" && (
              <button
                className="quiet"
                disabled={busy}
                onClick={() =>
                  void run(async () =>
                    setHandoff(
                      validateResearchHandoff(
                        await request(
                          "/research/runs/" + record.id + "/handoff",
                          {},
                        ),
                      ),
                    ),
                  )
                }
              >
                Validate Layer 4 handoff
              </button>
            )}
            {record.status === "completed" && (
              <button
                className="quiet"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    setFreshness(
                      validatePackageFreshness(
                        await request(
                          "/research/runs/" + record.id + "/freshness",
                          {},
                        ),
                      ),
                    );
                  })
                }
              >
                Check package freshness
              </button>
            )}
            {[
              "pending",
              "planning",
              "retrieving",
              "analyzing",
              "verifying",
              "synthesizing",
              "checking_gaps",
              "curating",
            ].includes(record.status) && (
              <button
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await request(
                      "/research/runs/" + record.id + "/cancel",
                      {},
                    );
                    await refresh();
                  })
                }
              >
                Cancel research run
              </button>
            )}
          </li>
        ))}
      </ul>
      {investigation && <InvestigationView investigation={investigation} />}
      {evidence && <EvidenceView bundle={evidence} />}
      {handoff?.ready && (
        <div>
          <button
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await request("/research/feedback", {
                  id: crypto.randomUUID(),
                  runId: handoff.runId,
                  kind: "useful",
                });
                setStatus("Research feedback recorded");
              })
            }
          >
            Useful package
          </button>
          <button
            disabled={busy}
            className="quiet"
            onClick={() =>
              void run(async () => {
                await request("/research/feedback", {
                  id: crypto.randomUUID(),
                  runId: handoff.runId,
                  kind: "too_long",
                });
                setStatus("Research feedback recorded; shorter future cycles");
              })
            }
          >
            Too long
          </button>
        </div>
      )}
      {(cycle || handoff || evaluation) && (
        <ResearchWorkflowView
          cycle={cycle}
          handoff={handoff}
          evaluation={evaluation}
        />
      )}
      {(memory || freshness) && (
        <ResearchMemoryView report={memory} freshness={freshness} />
      )}
      {knowledgePackage && <KnowledgePackageView value={knowledgePackage} />}
      {gaps && <GapResolutionView report={gaps} />}
      {synthesis && <SynthesisView synthesis={synthesis} />}
    </section>
  );
}
