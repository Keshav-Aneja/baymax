import type {
  CurationDecision,
  CurationRequest,
  CuratedAtom,
  EvidenceBundle,
  GapReport,
  KnowledgePackage,
  ResearchBrief,
  ResearchRun,
  CanonicalSynthesis,
} from "@baymax/contracts/research-curation";
import type { ResearchInput } from "../ranking/ranking.policy.ts";
import { evidenceId, normalizeAssertion } from "../evidence/passages.policy.ts";
import { sourceCoverageGap } from "../evidence/coverage-gap.policy.ts";
import {
  hasTopicalAnchor,
  relevanceTarget,
} from "../../shared/relevance.policy.ts";
import { assessClaim } from "../evidence/assessment.policy.ts";
export type CurationInput = {
  run: ResearchRun;
  brief: ResearchBrief;
  synthesis: CanonicalSynthesis;
  report: GapReport;
  bundles: EvidenceBundle[];
};
const minutes = { introductory: 2, intermediate: 4, technical: 6, advanced: 8 };
const sequenceOrder = {
  concept: 0,
  mechanism: 1,
  relationship: 2,
  "trade-off": 3,
  "failure-mode": 4,
  application: 5,
};
const unique = <T>(items: T[]) => [...new Set(items)];
const compareText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const stableRunKey = (input: CurationInput) =>
  JSON.stringify([
    normalizeAssertion(input.brief.objective),
    [...input.run.opportunity.topicIds].sort(),
    input.run.opportunity.origin,
  ]);
const stableAtomKey = (item: CuratedAtom) =>
  JSON.stringify([
    normalizeAssertion(item.atom.canonicalExplanation),
    item.passages
      .map((p) =>
        JSON.stringify([
          p.canonicalUrl,
          p.documentVersion,
          p.field,
          p.start,
          p.end,
        ]),
      )
      .sort(),
  ]);

/** Shared hard gates, before either legacy atom budgeting or reviewed whole-unit selection. */
export function collectEligibleAtoms(
  candidates: CurationInput[],
  input: ResearchInput,
  request: CurationRequest & { mode: KnowledgePackage["mode"] },
  at: string,
  stableSelection = false,
) {
  const { context } = input;
  const knowledge = new Map(
    context.effective.knowledge.map((k) => [k.conceptId, k]),
  );
  const mastered = (concept: string) => {
    const k = knowledge.get(concept);
    return (
      k?.level === "mastered" && Date.parse(k.nextReviewAt) > Date.parse(at)
    );
  };
  const decisions: CurationDecision[] = [];
  const queues = candidates
    .slice()
    .sort(
      (a, b) =>
        b.synthesis.postRanking.overallScore -
          a.synthesis.postRanking.overallScore ||
        (stableSelection
          ? compareText(stableRunKey(a), stableRunKey(b))
          : a.run.id.localeCompare(b.run.id)),
    )
    .map((candidate) => {
      const { run, brief, report, bundles } = candidate;
      const target = relevanceTarget(run, brief, context.topics);
      const eligible: CuratedAtom[] = [];
      const allPassages = bundles.flatMap((bundle) => bundle.passages);
      const blocked = report.gaps.some(
        (gap) => gap.blocking && gap.status !== "resolved",
      );
      for (const bundle of bundles)
        for (const atom of bundle.atoms) {
          const reject = (
            reason: string,
            outcome: CurationDecision["outcome"] = "excluded",
          ) =>
            decisions.push({ runId: run.id, atomId: atom.id, outcome, reason });
          if (blocked) {
            reject("Blocking research gap remains", "deferred");
            continue;
          }
          const claims = bundle.claims.filter((claim) =>
            atom.claimIds.includes(claim.id),
          );
          const evidence = bundle.references.filter((ref) =>
            atom.evidenceReferenceIds.includes(ref.id),
          );
          const passages = bundle.passages.filter((p) =>
            evidence.some((ref) => ref.passageId === p.id),
          );
          if (
            claims.length !== atom.claimIds.length ||
            evidence.length !== atom.evidenceReferenceIds.length ||
            evidence.some(
              (ref) =>
                ref.relationship !== "supports" ||
                !passages.some(
                  (p) =>
                    p.id === ref.passageId &&
                    !p.quarantined &&
                    p.documentId === ref.documentId &&
                    p.documentVersion === ref.documentVersion,
                ),
            ) ||
            claims.some(
              (claim) =>
                claim.kind !== "factual" ||
                claim.scope !== "source-reported" ||
                !bundle.assessments.some(
                  (a) => a.claimId === claim.id && a.status === "supported",
                ) ||
                !evidence.some((ref) => ref.claimId === claim.id) ||
                assessClaim(
                  claim,
                  {
                    statement: claim.statement,
                    kind: claim.kind,
                    references: [],
                  },
                  allPassages,
                  at,
                ).assessment.status !== "supported",
            )
          ) {
            reject("Unsupported, disputed or incomplete claim provenance");
            continue;
          }
          if (claims.some((claim) => sourceCoverageGap(claim.statement))) {
            reject(
              "Source reports missing information; preserve as an open question",
            );
            continue;
          }
          if (
            claims.some((claim) => !hasTopicalAnchor(claim.statement, target))
          ) {
            reject(
              "No direct lexical anchor to learner objective or target topic",
              "deferred",
            );
            continue;
          }
          if (
            atom.prerequisiteConceptIds.some((concept) => !mastered(concept))
          ) {
            reject("Prerequisites not yet demonstrated", "deferred");
            continue;
          }
          if (
            request.mode !== "revision" &&
            atom.conceptIds.length &&
            atom.conceptIds.every(mastered)
          ) {
            reject("Already mastered; retain for future revision", "deferred");
            continue;
          }
          if (
            atom.conceptIds.some((concept) =>
              context.effective.exclusions.includes(concept),
            )
          ) {
            reject("Explicit learner exclusion");
            continue;
          }
          const preferredDepth = context.effective.content.depth?.value;
          const reasons = [
            request.mode === "revision"
              ? "Revision objective"
              : "Eligible unmastered or due-for-review concept",
            "Source-attributed evidence; empirical verification remains qualified",
          ];
          if (preferredDepth === atom.difficulty)
            reasons.push("Matches learner depth preference");
          if (
            atom.conceptIds.some((concept) =>
              context.effective.focusPriorities.includes(concept),
            )
          )
            reasons.push("Matches current learning focus");
          if (
            request.mode === "practical" &&
            ["application", "failure-mode", "trade-off"].includes(atom.type)
          )
            reasons.push("Practical application objective");
          eligible.push({
            runId: run.id,
            atom,
            claims,
            evidence,
            passages,
            estimatedMinutes: minutes[atom.difficulty],
            personalizationReasons: reasons,
          });
        }
      return eligible.sort((a, b) => {
        const usefulness = (item: CuratedAtom) =>
          item.personalizationReasons.length +
          (request.mode === "practical" &&
          ["application", "failure-mode", "trade-off"].includes(item.atom.type)
            ? 2
            : 0);
        return (
          usefulness(b) - usefulness(a) ||
          sequenceOrder[a.atom.type] - sequenceOrder[b.atom.type] ||
          (stableSelection
            ? compareText(stableAtomKey(a), stableAtomKey(b))
            : a.atom.id.localeCompare(b.atom.id))
        );
      });
    });
  return { queues, decisions };
}
export function curateKnowledge(
  id: string,
  candidates: CurationInput[],
  input: ResearchInput,
  request: CurationRequest & { mode: KnowledgePackage["mode"] },
  at: string,
  stableSelection = false,
): KnowledgePackage {
  const { context } = input;
  const budget = Math.min(
    request.maxMinutes,
    context.effective.learningBudgetMinutes ?? request.maxMinutes,
  );
  const { queues, decisions } = collectEligibleAtoms(
    candidates,
    input,
    request,
    at,
    stableSelection,
  );
  const sequence: CuratedAtom[] = [];
  const seen = new Set<string>();
  const everyPassage = candidates.flatMap((item) =>
    item.bundles.flatMap((bundle) => bundle.passages),
  );
  let remaining = budget;
  // Round-robin keeps one high-ranked run from monopolizing a multi-topic session.
  while (queues.some((queue) => queue.length))
    for (const queue of queues) {
      const item = queue.shift();
      if (!item) continue;
      const key = normalizeAssertion(item.atom.canonicalExplanation);
      let reason: string | undefined;
      if (
        item.claims.some(
          (claim) =>
            assessClaim(
              claim,
              { statement: claim.statement, kind: claim.kind, references: [] },
              everyPassage,
              at,
            ).assessment.status !== "supported",
        )
      )
        reason = "Cross-run evidence contains unresolved competing claims";
      else if (seen.has(key)) reason = "Duplicate explanation in this session";
      else if (item.estimatedMinutes > remaining)
        reason = "Outside available learning-time budget";
      if (reason)
        decisions.push({
          runId: item.runId,
          atomId: item.atom.id,
          outcome: "deferred",
          reason,
        });
      else {
        seen.add(key);
        remaining -= item.estimatedMinutes;
        sequence.push(item);
        decisions.push({
          runId: item.runId,
          atomId: item.atom.id,
          outcome: "selected",
          reason: item.personalizationReasons.join("; "),
        });
      }
    }
  sequence.sort(
    (a, b) => sequenceOrder[a.atom.type] - sequenceOrder[b.atom.type],
  );
  return materializePackage(
    id,
    candidates,
    input,
    request,
    at,
    sequence,
    decisions,
  );
}

/** Build the immutable v1 internal package from the actual chosen atoms. */
export function materializePackage(
  id: string,
  candidates: CurationInput[],
  input: ResearchInput,
  request: CurationRequest & { mode: KnowledgePackage["mode"] },
  at: string,
  sequence: CuratedAtom[],
  decisions: CurationDecision[],
): KnowledgePackage {
  const { context } = input;
  const budget = Math.min(
    request.maxMinutes,
    context.effective.learningBudgetMinutes ?? request.maxMinutes,
  );
  const knowledge = new Map(
    context.effective.knowledge.map((k) => [k.conceptId, k]),
  );
  const mastered = (concept: string) => {
    const k = knowledge.get(concept);
    return (
      k?.level === "mastered" && Date.parse(k.nextReviewAt) > Date.parse(at)
    );
  };
  const target = unique(sequence.flatMap((item) => item.atom.conceptIds));
  for (const { run } of candidates)
    if (!sequence.some((item) => item.runId === run.id))
      decisions.push({
        runId: run.id,
        outcome: "deferred",
        reason:
          "No eligible atom selected for this learning session; retain opportunity for later",
      });
  return {
    id,
    userId: context.profile.userId,
    version: 1,
    contractVersion: 1,
    profileVersion: context.profile.version,
    researchRunIds: candidates.map((c) => c.run.id),
    opportunityIds: unique(candidates.map((c) => c.run.opportunity.id)),
    learningIntentIds: unique(
      candidates.flatMap((c) =>
        c.run.opportunity.learningIntentId
          ? [c.run.opportunity.learningIntentId]
          : [],
      ),
    ),
    mode: request.mode,
    learningObjectives: unique(candidates.map((c) => c.brief.objective)),
    sequence,
    targetConceptIds: target,
    prerequisiteConceptIds: unique(
      sequence.flatMap((item) => item.atom.prerequisiteConceptIds),
    ),
    assumedKnowledge: unique(
      sequence.flatMap((item) =>
        item.atom.prerequisiteConceptIds.filter(mastered),
      ),
    ),
    misconceptions: context.effective.knowledge
      .filter((k) => target.includes(k.conceptId))
      .flatMap((k) =>
        k.misconceptions
          .filter((m) => m.active)
          .map((m) => ({
            conceptId: k.conceptId,
            label: m.label,
            evidenceIds: m.evidenceIds,
          })),
      ),
    takeaways: sequence.map((item) => item.atom.canonicalExplanation),
    limitations: unique([
      "Source-reported metadata only; not independently verified empirical claims",
      ...sequence.flatMap((item) => item.atom.limitations),
    ]),
    openQuestions: unique(
      candidates.flatMap((c) =>
        c.report.gaps
          .filter((g) => g.status !== "resolved")
          .map((g) => g.question),
      ),
    ),
    decisions,
    maxMinutes: budget,
    estimatedMinutes: sequence.reduce(
      (sum, item) => sum + item.estimatedMinutes,
      0,
    ),
    quality: sequence.length ? "qualified" : "blocked",
    createdAt: at,
  };
}
export function packageId(userId: string, runIds: string[]) {
  return evidenceId("package", [userId, ...runIds.slice().sort()]);
}
