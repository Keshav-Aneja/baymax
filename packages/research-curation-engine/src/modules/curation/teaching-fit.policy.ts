import type {
  CuratedAtom,
  Fit,
  ReviewedTeachingMaterial,
  GapReason,
} from "@baymax/contracts/research-curation";
import type { LearnerContext } from "@baymax/contracts/user-preference-engine";
import {
  contentLevel,
  unexplainedNotation,
} from "../evidence/teaching-level.policy.ts";
const depthOrder = {
  introductory: 0,
  intermediate: 1,
  technical: 2,
  advanced: 3,
};
const normalized = (value: string) =>
  value.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
export function conceptPermitted(context: LearnerContext, id: string) {
  const seen = new Set<string>();
  let candidate: string | undefined = id;
  while (candidate) {
    if (seen.has(candidate) || context.effective.exclusions.includes(candidate))
      return false;
    seen.add(candidate);
    const topic = context.topics.find((t) => t.id === candidate);
    if (!topic) return false;
    candidate = topic.parentId;
  }
  return true;
}
const demonstrated = (context: LearnerContext, id: string, at: string) =>
  conceptPermitted(context, id) &&
  context.effective.knowledge.some(
    (k) =>
      k.conceptId === id &&
      k.level === "mastered" &&
      k.confidence >= 0.65 &&
      Date.parse(k.nextReviewAt) > Date.parse(at),
  );
function unresolvedTerm(context: LearnerContext, term: string, at: string) {
  const candidates = context.topics.filter((t) =>
    [t.label, ...t.aliases].some((s) => normalized(s) === normalized(term)),
  );
  return (
    candidates.length !== 1 ||
    !candidates[0] ||
    !demonstrated(context, candidates[0].id, at)
  );
}
export function teachingFit(
  atom: CuratedAtom,
  context: LearnerContext,
  at: string,
  material?: ReviewedTeachingMaterial,
  confirmed: readonly string[] = [],
): { fit: Fit; failure?: GapReason } {
  const requiredConceptIds = [
    ...new Set([
      ...atom.atom.prerequisiteConceptIds,
      ...confirmed,
      ...(material?.requiredConceptIds ?? []),
    ]),
  ].sort();
  const statement = atom.claims.map((c) => c.statement).join(" ");
  const level = material?.level ?? contentLevel(statement);
  const unexplainedTerms = (
    material?.unexplainedTerms ?? unexplainedNotation(statement)
  ).filter((t) => unresolvedTerm(context, t, at));
  const reasons: string[] = [];
  let failure: GapReason | undefined;
  if (requiredConceptIds.some((id) => !demonstrated(context, id, at))) {
    failure = "prerequisite";
    reasons.push("missing-preparation");
  }
  const desired = context.effective.content.depth?.value;
  if (
    !failure &&
    (level === "unknown" ||
      unexplainedTerms.length > 0 ||
      (desired != null && depthOrder[level] > depthOrder[desired]))
  ) {
    failure = "level";
    reasons.push("unconfirmed-level-fit");
  }
  if (
    !failure &&
    !desired &&
    level !== "introductory" &&
    !atom.atom.conceptIds.some((id) => demonstrated(context, id, at))
  ) {
    // An accessible reviewed check can establish introductory preparation;
    // no unknown learner is assumed capable of a technical lesson.
    if (level === "technical" || level === "advanced") {
      failure = "level";
      reasons.push("unknown-advanced-preparation");
    }
  }
  if (!failure) reasons.push("eligible-reviewed-level");
  return {
    fit: {
      atomId: atom.atom.id,
      level,
      basis: material ? "reviewed" : level === "unknown" ? "unknown" : "rule",
      requiredConceptIds,
      unexplainedTerms,
      reasons,
    },
    ...(failure ? { failure } : {}),
  };
}
