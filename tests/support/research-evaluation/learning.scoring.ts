import assert from "node:assert/strict";
import { countRatio, sorted, same } from "./benchmark.metrics.ts";
import { verifyProvenance } from "./benchmark.provenance.ts";
import { fixtureUrl, type SourceFixture } from "./benchmark.validators.ts";
import { viewWithSources } from "./benchmark.view.ts";
import { leadUrl, paperUrl } from "./learning.replay.ts";
import type { LearningObservation } from "./learning.observation.ts";
import { objectiveRecall } from "./learning.objective-rubric.ts";
import { validateTrace } from "./learning.trace.ts";
import {
  validateRubric,
  type CaseInput,
  type Rubric,
  type Disposition,
} from "./learning.validators.ts";

function inventory(input: CaseInput) {
  const map = new Map<string, SourceFixture>();
  function add(url: string, id: string, title: string, text: string) {
    map.set(url, {
      id,
      title,
      text,
      type: "article",
      owner: "learner",
      lineage: id,
      relevance: "related",
    });
  }
  for (const seed of input.seeds)
    add(fixtureUrl(input.id, seed.id), seed.id, seed.title, seed.text);
  input.leads.forEach((d, i) => add(leadUrl(d.id), "lead-" + i, d.title, ""));
  input.papers.forEach((d, i) =>
    add(paperUrl(d.id), "paper-" + i, d.title, d.text),
  );
  return map;
}
export const stages = [
  "absent",
  "no-opportunity",
  "no-run",
  "retrieval",
  "segmentation",
  "extraction",
  "assessment",
  "atom",
  "selection",
  "time",
  "handoff",
  "delivered",
] as const;
type Stage = (typeof stages)[number];

export function scoreLearning(
  input: CaseInput,
  rubric: Rubric,
  obs: LearningObservation,
) {
  validateRubric(input, rubric);
  const sources = inventory(input);
  const view = viewWithSources(sources, obs);
  const provenance = verifyProvenance(view);
  assert.deepEqual(provenance.violations, []);
  const { cycle, trial } = obs;
  const { allocated, used } = cycle.metrics;
  assert.ok(
    allocated.maxDocuments <= 25 &&
      allocated.maxIterations <= 8 &&
      used.maxDocuments <= allocated.maxDocuments &&
      used.maxIterations <= allocated.maxIterations,
  );
  assert.equal(used.maxTokens + used.maxCostMicros, 0);
  assert.ok(obs.runs.length <= 1 && obs.outboundAttempts <= 2);
  const run = obs.runs[0];
  const disposition: Disposition =
    cycle.failure || cycle.results.some((r) => r.status === "failed")
      ? "failed"
      : !obs.opportunities.length
        ? "no-opportunity"
        : !run
          ? "no-run"
          : run.handoff?.ready
            ? "ready"
            : "blocked";
  const key = (url: string) => {
    const entry = sources.get(url);
    assert.ok(entry, "Unknown document in observation");
    return entry.id;
  };
  const sourceKey = (id: string) => {
    const doc = view.documents.get(id);
    assert.ok(doc, "Missing document version");
    return key(doc.content.canonicalUrl);
  };
  const decisionTrace = validateTrace(obs.decisionTrace).map(
    (batch, index) => ({
      batch: index + 1,
      stage: batch.stage,
      limit: batch.limit,
      entries: batch.entries.map(({ documentId, ...entry }) => ({
        ...entry,
        source: sourceKey(documentId),
      })),
    }),
  );
  const all = obs.documents.map((doc) => {
    const fixture = sources.get(doc.content.canonicalUrl);
    assert.ok(
      fixture && doc.scope === "user:benchmark-learner" && doc.version === 1,
    );
    assert.equal(doc.content.title, fixture.title);
    assert.equal(doc.content.description ?? "", fixture.text);
    return fixture.id;
  });
  const leads = new Set(
    obs.documents
      .filter((d) => d.content.discoveryOnly || !d.content.description)
      .map((d) => key(d.content.canonicalUrl)),
  );
  const pool = obs.pool.map((m) => ({
    source: key(m.document.content.canonicalUrl),
    score: Number(m.score.toFixed(4)),
  }));
  const qualified = obs.opportunities.map((o) =>
    o.candidates.map((c) => sourceKey(c.documentId)),
  );
  const chosen =
    run?.investigation.run.opportunity.candidates.map((c) =>
      sourceKey(c.documentId),
    ) ?? [];
  const ranking = obs.ranking.map((d) => {
    const opportunity = obs.opportunities.find((o) => o.id === d.opportunityId);
    return {
      origin: opportunity?.origin ?? "unqualified",
      decision: d.decision,
      score: d.overallScore,
      reasons: d.reasons,
      sources:
        opportunity?.candidates.map((c) => sourceKey(c.documentId)) ?? [],
    };
  });
  const questions =
    run?.investigation.results
      .map((q) => ({
        id: q.questionId,
        status: q.status,
        reserved: q.documentLimit,
        sources: q.documents.map((d) => sourceKey(d.document.id)),
        pool:
          obs.questionPools
            .get(q.questionId)
            ?.map((m) => key(m.document.content.canonicalUrl)) ?? [],
      }))
      .sort((a, b) => a.id.localeCompare(b.id)) ?? [];
  const slots = questions.flatMap((q) => q.sources);
  const retrieved = sorted([...view.retrieved].map(key));
  const bundleAtoms = view.bundles.flatMap((b) => b.atoms);
  const decisions = run?.package?.decisions ?? [];
  const selected = run?.package?.sequence ?? [];
  const delivered = view.selected;
  assert.ok(!run?.handoff?.ready || delivered.length > 0);
  // Legacy Crossref titles can appear as context. No title or lead may support a claim.
  assert.ok(
    !view.passages.some(
      (p) => view.documents.get(p.documentId)?.content.discoveryOnly,
    ),
  );
  assert.ok(
    !view.bundles.some((b) =>
      b.references.some(
        (r) =>
          r.relationship === "supports" && leads.has(sourceKey(r.documentId)),
      ),
    ),
  );
  const passageKeys = (items: typeof selected) =>
    new Set(
      items.flatMap((a) =>
        a.evidence
          .filter((e) => e.relationship === "supports")
          .map((e) => e.passageId),
      ),
    );
  const selectedPassages = passageKeys(selected);
  const deliveredPassages = passageKeys(delivered);
  function firstLoss(
    span: Rubric["outcomes"][number]["alternatives"][number][number],
  ): Stage {
    if (!all.includes(span.source)) return "absent";
    if (!obs.opportunities.length) return "no-opportunity";
    if (!run) return "no-run";
    // Initial research re-searches the entire corpus. Missing K qualification alone is not a causal loss.
    if (!retrieved.includes(span.source)) return "retrieval";
    const passage = view.passages.find(
      (p) =>
        sourceKey(p.documentId) === span.source &&
        p.documentVersion === span.version &&
        p.field === span.field &&
        p.start === span.start &&
        p.end === span.end &&
        p.text === span.exactText,
    );
    if (!passage) return "segmentation";
    const claims = view.evidenceClaims.filter((c) =>
      same(c.statement, passage.text),
    );
    if (!claims.length) return "extraction";
    const ids = new Set(claims.map((c) => c.id));
    const supported = view.bundles.some((b) =>
      b.references.some(
        (r) =>
          ids.has(r.claimId) &&
          r.passageId === passage.id &&
          r.relationship === "supports" &&
          b.assessments.some(
            (a) => a.claimId === r.claimId && a.status === "supported",
          ),
      ),
    );
    if (!supported) return "assessment";
    const atoms = bundleAtoms.filter((a) =>
      a.claimIds.some((id) => ids.has(id)),
    );
    if (!atoms.length) return "atom";
    if (!selectedPassages.has(passage.id)) {
      return decisions.some(
        (d) =>
          atoms.some((a) => a.id === d.atomId) &&
          d.reason === "Outside available learning-time budget",
      )
        ? "time"
        : "selection";
    }
    return deliveredPassages.has(passage.id) ? "delivered" : "handoff";
  }
  const outcomes = rubric.outcomes.map((o) => {
    // A conjunction fails at the earliest missing span. An alternative survives as long as its best path.
    const paths = o.alternatives.map((group) =>
      group.map((span) => ({ source: span.source, stage: firstLoss(span) })),
    );
    const index = Math.max(
      0,
      ...paths.map((group) =>
        Math.min(...group.map((p) => stages.indexOf(p.stage))),
      ),
    );
    const stage = stages[index];
    assert.ok(stage);
    return { id: o.id, stage, paths };
  });
  const essentialSources = new Set(
    rubric.outcomes.flatMap((o) => o.alternatives.flat().map((s) => s.source)),
  );
  const hits = outcomes.filter((o) => o.stage === "delivered").length;
  const answerable = outcomes.filter((o) => o.stage !== "absent").length;
  const firstRank = pool.findIndex((m) => essentialSources.has(m.source));
  const top = pool.slice(0, 5);
  const trace = sorted(all).map((source) => {
    const passages = view.passages.filter(
      (p) => sourceKey(p.documentId) === source && p.field === "description",
    );
    const refs = view.bundles.flatMap((b) =>
      b.references.filter(
        (r) =>
          sourceKey(r.documentId) === source && r.relationship === "supports",
      ),
    );
    const atoms = bundleAtoms.filter((a) =>
      a.evidenceReferenceIds.some((id) => refs.some((r) => r.id === id)),
    );
    return {
      source,
      lead: leads.has(source),
      poolRank: pool.findIndex((m) => m.source === source) + 1 || null,
      qualified: qualified.some((list) => list.includes(source)),
      chosen: chosen.includes(source),
      slots: slots.filter((s) => s === source).length,
      passages: passages.length,
      atoms: atoms.length,
      omitted: decisions
        .filter(
          (d) =>
            d.outcome !== "selected" && atoms.some((a) => a.id === d.atomId),
        )
        .map((d) => d.reason)
        .sort(),
      deliveredOffsets: passages
        .filter((p) => deliveredPassages.has(p.id))
        .map((p) => [p.start, p.end]),
    };
  });
  return {
    caseId: input.id,
    ...trial,
    disposition,
    coverage: countRatio(hits, outcomes.length),
    answerableCoverage: countRatio(hits, answerable),
    incompleteReady: disposition === "ready" && hits < outcomes.length,
    precisionAt5: countRatio(
      top.filter((m) => essentialSources.has(m.source)).length,
      top.length,
    ),
    firstSupportingRank: firstRank < 0 ? null : firstRank + 1,
    eligibleOpportunities: obs.opportunities.length,
    documents: all.length,
    metadataOnly: leads.size,
    replayRequests: obs.outboundAttempts,
    discoveryQueries: obs.discovery.metrics.queries,
    allocated,
    used,
    durableInvestigatedVersions: obs.durableInvestigatedVersions,
    objectiveRecall: objectiveRecall(
      rubric,
      obs.objectiveShadows.map((s) => s.plan),
    ),
    objectiveShadow: obs.objectiveShadows.map(({ plan, verdict }) => ({
      objectiveId: plan.objectiveId,
      planVersion: plan.planVersion,
      planningState: plan.planningState,
      promised: plan.sessionFacetIds.length,
      parentFacets: plan.facets.length,
      pendingClauses: plan.pendingClauseIds.length,
      researchSupported: verdict.research.facets.filter(
        (f) => f.state === "supported",
      ).length,
      deliveredSupported: verdict.delivery.facets.filter(
        (f) => f.state === "supported",
      ).length,
      status: verdict.status,
      reasons: verdict.reasons,
      hadRun: Boolean(verdict.runId),
    })),
    unassessedRuns: obs.unassessedRuns,
    learnerHandoffs: obs.lessonHandoffs.map((h) => ({
      status: h.status,
      reason: h.status === "blocked" ? h.reason : undefined,
      nextAction: h.status === "blocked" ? h.nextAction : undefined,
      units: h.status === "blocked" ? 0 : h.units.length,
      gaps: h.gaps.map((g) => ({ reason: g.reason, nextAction: g.nextAction })),
      remainingFacets: h.parentRemainder.facetIds.length,
      pendingClauses: h.parentRemainder.pendingClauseIds.length,
    })),
    learnerDecisions: obs.lessonDecisions.map((d) => ({
      status: d.verdict.status,
      reason: d.verdict.status === "blocked" ? d.verdict.reason : undefined,
      researchSupported: d.research.facets.filter(
        (f) => f.state === "supported",
      ).length,
      deliveredSupported: d.delivery.facets.filter(
        (f) => f.state === "supported",
      ).length,
      units: d.units.length,
    })),

    groupCount: obs.searchGroups.length,
    criterionRepairs: obs.criterionActions.map((a) => ({
      ordinal: a.ordinal,
      criterionId: a.criterionId,
      strategy: a.strategy,
      before: a.before,
      after: a.after,
      status: a.status,
      chargedUnits: a.chargedUnits,
      gain: a.gain,
      stopDetail: a.stopDetail,
    })),
    initialSlots: slots.length,
    initialLeadSlots: slots.filter((s) => leads.has(s)).length,
    initialRepeatSlots: slots.length - new Set(slots).size,
    uniqueInitialText: new Set(slots.filter((s) => !leads.has(s))).size,
    selectedAtoms: selected.length,
    handedOffAtoms: delivered.length,
    unresolvedClaims: cycle.metrics.unresolvedClaims,
    questionGaps:
      run?.gaps?.gaps.filter((g) => g.questionId && g.status !== "resolved")
        .length ?? null,
    citations: countRatio(provenance.validRefs, provenance.totalRefs),
    outcomes,
    pool,
    qualified,
    chosen,
    ranking,
    questions,
    decisionTrace,
    retrieved,
    trace,
    durations: obs.durations,
    elapsedMs: obs.elapsedMs,
  };
}
export type LearningScore = ReturnType<typeof scoreLearning>;
