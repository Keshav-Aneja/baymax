import type {
  ResearchBrief,
  ResearchRun,
} from "@baymax/contracts/research-curation";
import type { Topic } from "@baymax/contracts/user-preference-engine";

const genericTerms = new Set(
  "a an the of and or to for from on in by about as at with is are was were be been do does did can could should would will may how why what when where which who it this that these those their its more less not only without under over each different same relevant research source evidence learning objective question context mechanism analysis information findings result results use uses using understand study studies topic document documentation report reports data".split(
    " ",
  ),
);
function root(token: string) {
  if (token.length <= 3) return token;
  const value = token
    .replace(/ies$/, "y")
    .replace(/(?:ing|ed)$/, "")
    .replace(/(?:ches|shes|xes|zes|sses)$/, (suffix) => suffix.slice(0, -2))
    .replace(/(?<!s)s$/, "");
  return value.length >= 4 ? value.replace(/e$/, "") : value;
}
function terms(value: string) {
  return new Set(
    (
      value
        .normalize("NFKC")
        .toLowerCase()
        .match(/[\p{L}\p{N}]+/gu) ?? []
    )
      .filter((word) => word.length >= 2 && !genericTerms.has(word))
      .map(root),
  );
}
export function relevanceTarget(
  run: ResearchRun,
  brief: ResearchBrief,
  topics: readonly Topic[],
) {
  const labels = topics
    .filter((topic) => run.opportunity.topicIds.includes(topic.id))
    .flatMap((topic) => [topic.label, ...topic.aliases]);
  const concepts = terms(labels.join(" ") || run.opportunity.title);
  const objective = terms(brief.objective);
  return { concepts, objective };
}
/** Conservative lexical admissibility, not semantic entailment or a learned ranking. */
export function hasTopicalAnchor(
  statement: string,
  target: ReturnType<typeof relevanceTarget>,
) {
  const words = terms(statement);
  if ([...words].some((word) => target.concepts.has(word))) return true;
  return [...words].filter((word) => target.objective.has(word)).length >= 2;
}
