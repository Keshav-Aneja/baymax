import type {
  Criterion,
  Document,
  ObjectivePlan,
  SearchGroup,
} from "@baymax/contracts/knowledge-opportunities";
import type { LearnerContext } from "@baymax/contracts/user-preference-engine";
import {
  evidenceSegments,
  suspicious,
} from "@baymax/contracts/knowledge-opportunities/evidence-text";
import { stableDocumentCompare } from "./discovery.policy.ts";
import { phraseIn, relationTerms } from "./query-terms.policy.ts";
import { scopedAliases } from "./query-plan.policy.ts";
import { blockedTopic } from "../learning-planner/learning-graph.policy.ts";
import { normalizeSearch } from "./query-terms.policy.ts";

export const answerabilityVersion = "answerability-v1";
export type PotentialFeatures = {
  subject: number;
  relation: number;
  requestedRole: number;
  levelFit: number;
  sourceFit: number;
  baseScore: number;
};
export function potentialScore(f: PotentialFeatures) {
  const unit = (x: number) =>
    Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : 0;
  return (
    0.3 * unit(f.subject) +
    0.3 * unit(f.relation) +
    0.15 * unit(f.requestedRole) +
    0.1 * unit(f.levelFit) +
    0.1 * unit(f.sourceFit) +
    0.05 * unit(f.baseScore)
  );
}
type Candidate = { document: Document; sourceIds: string[]; score: number };
export type Answerability = {
  potential: number;
  features: PotentialFeatures;
  plausibleCriterionIds: string[];
  sourceGroup: string;
};

/** Heuristic only: does this permitted, usable document appear worth reading?
 * Never equates a predicted relation with evidence or criterion support. */
export function answerability(
  document: Document,
  baseScore: number,
  group: SearchGroup,
  plan: ObjectivePlan,
  context: LearnerContext,
  topicIds: readonly string[] = [],
): Answerability {
  const criteria = plan.facets
    .flatMap((f) => f.criteria)
    .filter((c) => group.criterionIds.includes(c.id));
  const segments = evidenceSegments(document.content.description ?? "")
    .filter((s) => !suspicious(s.text))
    .map((s) => s.text);
  const body = segments.join(" ");
  const permittedIds = new Set([
    ...topicIds,
    ...plan.facets
      .filter((f) => group.facetIds.includes(f.id))
      .flatMap((f) => f.targetConceptIds),
  ]);
  const aliases = context.topics
    .filter((t) => permittedIds.has(t.id) && !blockedTopic(context, t.id))
    .flatMap((t) => [t.label, ...t.aliases])
    .filter(
      (a) =>
        context.topics.filter((t) =>
          [t.label, ...t.aliases].some(
            (v) => normalizeSearch(v) === normalizeSearch(a),
          ),
        ).length === 1,
    );
  const targetAnchor = aliases.some(
    (a) => phraseIn(body, a) || phraseIn(document.content.title, a),
  );
  const signals = criteria.map((criterion: Criterion) => {
    const subjects = [
      criterion.subject,
      ...scopedAliases(context, criterion.subject),
    ];
    const hasSubject = (text: string) =>
      subjects.some((subject) => phraseIn(text, subject));
    const [, , predicate] = relationTerms[criterion.relation];
    const demandedObject = (text: string) =>
      !criterion.object || phraseIn(text, criterion.object);
    const conditions = (text: string) =>
      criterion.conditions.every((c) => phraseIn(text, c));
    const strong = segments.some(
      (s) =>
        hasSubject(s) &&
        predicate.test(s) &&
        demandedObject(s) &&
        conditions(s),
    );
    const related =
      hasSubject(body) && demandedObject(body) && predicate.test(body);
    return {
      id: criterion.id,
      subject: hasSubject(body)
        ? 1
        : hasSubject(document.content.title)
          ? 0.5
          : targetAnchor
            ? 0.5
            : 0,
      relation: strong ? 1 : related ? 0.5 : 0,
      role: strong ? 1 : predicate.test(body) ? 0.5 : 0,
    };
  });
  const best = signals.sort(
    (a, b) =>
      b.subject + b.relation + b.role - (a.subject + a.relation + a.role) ||
      a.id.localeCompare(b.id),
  )[0];
  const introduction =
    /\b(?:introduction|overview|beginner|fundamentals|basic|primer)\b/i.test(
      document.content.title,
    );
  const specialist =
    /\b(?:advanced|asymptotic|higher.order|nonperturbative|generalized)\b/i.test(
      document.content.title,
    );
  const levelFit =
    plan.learnerDepth === "unknown"
      ? 0.5
      : plan.learnerDepth === "introductory"
        ? specialist
          ? 0
          : introduction
            ? 1
            : 0.5
        : specialist
          ? 1
          : introduction
            ? 0
            : 0.5;
  const type = document.content.type;
  const sourceFit =
    group.purpose === "evidence"
      ? type === "research_paper"
        ? 1
        : type === "social_post"
          ? 0
          : 0.5
      : type === "article" || type === "documentation"
        ? 1
        : type === "social_post"
          ? 0
          : 0.5;
  const features = {
    subject: best?.subject ?? 0,
    relation: best?.relation ?? 0,
    requestedRole: best?.role ?? 0,
    levelFit,
    sourceFit,
    baseScore,
  };
  const sourceGroup =
    document.content.doi?.toLowerCase() ??
    new URL(document.content.canonicalUrl).hostname
      .replace(/^www\./, "")
      .toLowerCase();
  return {
    potential: features.subject === 0 ? 0 : potentialScore(features),
    features,
    plausibleCriterionIds: signals
      .filter((s) => s.relation === 1)
      .map((s) => s.id),
    sourceGroup,
  };
}

type RankedCandidate<T> = { item: T; signal: Answerability };
export function rankForGroup<T extends Candidate>(
  candidates: readonly T[],
  group: SearchGroup,
  plan: ObjectivePlan,
  context: LearnerContext,
  diverse: boolean,
  topicIds: readonly string[] = [],
  advisorFits?: ReadonlyMap<string, number>,
): RankedCandidate<T>[] {
  const remaining: RankedCandidate<T>[] = candidates
    .map((item) => ({
      item,
      signal: answerability(
        item.document,
        item.score,
        group,
        plan,
        context,
        topicIds,
      ),
    }))
    .filter((x) => x.signal.features.subject > 0);
  const ranked: RankedCandidate<T>[] = [];
  const criteria = new Set(group.criterionIds);
  const sources = new Set<string>();
  const score = (x: RankedCandidate<T>) => {
    const fit = advisorFits?.get(
      x.item.document.id + ":" + x.item.document.version,
    );
    const potential =
      fit === undefined
        ? x.signal.potential
        : 0.8 * x.signal.potential + 0.2 * Math.max(0, Math.min(1, fit));
    if (!diverse || !ranked.length) return potential;
    const novel =
      x.signal.plausibleCriterionIds.filter((id) => criteria.has(id)).length /
      Math.max(1, criteria.size);
    return (
      0.7 * potential +
      0.25 * novel +
      0.05 * (sources.has(x.signal.sourceGroup) ? 0 : 1)
    );
  };
  while (remaining.length) {
    remaining.sort(
      (a, b) =>
        score(b) - score(a) ||
        stableDocumentCompare(a.item.document, b.item.document),
    );
    const next = remaining.shift();
    if (!next) break;
    ranked.push(next);
    sources.add(next.signal.sourceGroup);
    for (const id of next.signal.plausibleCriterionIds) criteria.delete(id);
  }
  return ranked;
}
