import type {
  ObjectivePlan,
  Criterion,
} from "@baymax/contracts/knowledge-opportunities";
import type { Rubric } from "./learning.validators.ts";

/** Evaluation-only annotations of the existing four synthetic goals.
 * Lexical diagnostic, not semantic adjudication; these strings never enter planning.
 */
const labels: Record<
  string,
  Record<string, { cue: string; relations: Criterion["relation"][] }>
> = {
  quarks: {
    definition: { cue: "quark", relations: ["defines"] },
    flavors: { cue: "flavors", relations: ["defines", "distinguishes"] },
    charge: { cue: "color charge", relations: ["defines", "distinguishes"] },
    confinement: {
      cue: "confinement",
      relations: ["causes", "constrains", "defines"],
    },
    experiment: {
      cue: "experimental evidence",
      relations: ["observes", "supports-inference"],
    },
  },
  inference: {
    latency: {
      cue: "latency",
      relations: ["distinguishes", "defines", "causes"],
    },
    capacity: { cue: "kv cache", relations: ["constrains"] },
    batching: {
      cue: "continuous batching",
      relations: ["defines", "applies", "causes"],
    },
    quantization: {
      cue: "quantization",
      relations: ["defines", "constrains", "causes"],
    },
    draft: {
      cue: "speculative decoding",
      relations: ["defines", "applies", "causes"],
    },
    cost: { cue: "cost", relations: ["qualifies", "constrains", "causes"] },
  },
  verification: {
    feedback: { cue: "execution feedback", relations: ["causes", "applies"] },
    independence: {
      cue: "independent regression tests",
      relations: ["applies", "distinguishes"],
    },
    validity: {
      cue: "test limitations",
      relations: ["qualifies", "distinguishes"],
    },
    audit: {
      cue: "audit",
      relations: ["observes", "supports-inference", "applies"],
    },
    stopping: { cue: "retry limits", relations: ["constrains", "qualifies"] },
  },
  queues: { cause: { cue: "acknowledgement", relations: ["causes"] } },
};
export const objectiveRubricVersion = "synthetic-clause-recall-v1";
export function objectiveRecall(
  rubric: Rubric,
  plans: readonly ObjectivePlan[],
) {
  if (!plans.length) return null;
  return rubric.outcomes.map((outcome) => {
    const label = labels[rubric.id]?.[outcome.id];
    if (!label) return { id: outcome.id, state: "unassessed" as const };
    const has = (text: string) =>
      text.normalize("NFKC").toLowerCase().includes(label.cue);
    for (const plan of plans) {
      for (const facet of plan.facets) {
        if (
          facet.criteria.some(
            (c) =>
              label.relations.includes(c.relation) &&
              has([c.requirement, c.subject, c.object ?? ""].join(" ")),
          ) &&
          !facet.clauseIds.every((id) => plan.pendingClauseIds.includes(id))
        )
          return { id: outcome.id, state: "mapped" as const };
      }
    }
    const pending = plans.some((plan) => plan.clauses.some((c) => has(c.text)));
    return {
      id: outcome.id,
      state: pending ? ("pending" as const) : ("absent" as const),
    };
  });
}
