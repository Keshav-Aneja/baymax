import assert from "node:assert/strict";
import {
  CaseInput,
  validateRubric,
  type Rubric,
} from "./learning.validators.ts";
import { learningCases } from "./learning-cases.ts";
import { syntheticCapture, type CaptureBody } from "./acquisition.replay.ts";
type Paper = { id: string; title: string; text: string };
const xml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const paperFeed = (papers: readonly Paper[]) =>
  '<feed xmlns="http://www.w3.org/2005/Atom">' +
  papers
    .map(
      (p) =>
        "<entry><id>https://arxiv.org/abs/" +
        p.id +
        "</id><title>" +
        xml(p.title) +
        '</title><link rel="alternate" href="https://arxiv.org/abs/' +
        p.id +
        '"/><summary>' +
        xml(p.text) +
        "</summary><published>2027-01-01T00:00:00Z</published><author><name>Synthetic Author</name></author></entry>",
    )
    .join("") +
  "</feed>";
const leadFeed = (leads: readonly { id: string; title: string }[]) =>
  JSON.stringify({
    message: { items: leads.map((l) => ({ DOI: l.id, title: [l.title] })) },
  });
export type Experiment =
  "wording" | "strategy" | "provider" | "educational-ceiling";
export type AcquisitionArm = {
  id: string;
  experiment: Experiment;
  side: "control" | "treatment";
  captures: CaptureBody[];
  seedIds: string[];
};
export type AcquisitionCase = {
  input: CaseInput;
  rubric: Rubric;
  arms: AcquisitionArm[];
  relevantPapers: readonly string[];
  relevantLeads: readonly string[];
  stratum: "development" | "synthetic-challenge";
};
function arm(
  experiment: Experiment,
  side: "control" | "treatment",
  captures: CaptureBody[],
  seedIds: string[] = [],
): AcquisitionArm {
  return { id: experiment + "-" + side, experiment, side, captures, seedIds };
}
function create(
  id: string,
  seedIds: readonly string[],
  publicPhrase: string,
  gapPhrase: string,
): AcquisitionCase {
  const original = learningCases.find((c) => c.input.id === id);
  assert.ok(original);
  const seeds = seedIds.map((s) => {
    const seed = original.input.seeds.find((x) => x.id === s);
    assert.ok(seed);
    return seed;
  });
  const papers: Paper[] = seeds.map((seed, i) => ({
    id: "2701." + String(100 + i).padStart(5, "0") + "v1",
    title: seed.title + " — " + original.input.topic,
    text: seed.text,
  }));
  const mappedLeads = seeds.map((seed, i) => ({
    id: "10.1234/" + id + "-mapped-" + i,
    title: seed.title + " — " + original.input.topic + " bibliography",
  }));
  // Each alternate source is independently identified and exact-text labeled, not a relabel of metadata.
  const input = CaseInput.parse({
    ...original.input,
    papers: [...papers, ...original.input.papers],
    leads: [...original.input.leads, ...mappedLeads],
  });
  const rubric = validateRubric(input, {
    ...original.rubric,
    outcomes: original.rubric.outcomes.map((o) => {
      const variants = o.alternatives.flatMap((group) => {
        const matches = group.map((span) =>
          seeds.findIndex((s) => s.id === span.source),
        );
        return matches.every((i) => i >= 0)
          ? [
              group.map((span, i) => ({
                ...span,
                source: "paper-" + matches[i],
              })),
            ]
          : [];
      });
      return { ...o, alternatives: [...o.alternatives, ...variants] };
    }),
  });
  const q = (queryId: string, text: string) => ({
    id: id + "-" + queryId,
    text,
  });
  const a = (
    fixtureId: string,
    query: ReturnType<typeof q>,
    docs: Paper[],
    status: 200 | 429 | 503 = 200,
  ) =>
    syntheticCapture(
      id + "-" + fixtureId,
      query,
      "arxiv",
      10,
      paperFeed(docs),
      status,
    );
  const c = (
    fixtureId: string,
    query: ReturnType<typeof q>,
    docs: typeof input.leads,
  ) =>
    syntheticCapture(
      id + "-" + fixtureId,
      query,
      "crossref",
      10,
      leadFeed(docs),
    );
  const literal = q("literal", input.topic),
    foundation = q("foundation", publicPhrase),
    gap = q("gap", gapPhrase),
    broad = q("broad", "General " + input.topic + " study");
  const first = papers.slice(0, 1),
    lowerFit = original.input.papers.slice(0, 1),
    rest = input.leads.slice(0, 1);
  return {
    input,
    rubric,
    relevantPapers: papers.map((p) => "https://arxiv.org/abs/" + p.id),
    relevantLeads: mappedLeads.map((l) => "https://doi.org/" + l.id),
    stratum: id === "verification" ? "development" : "synthetic-challenge",
    arms: [
      arm("wording", "control", [a("wording-c", literal, lowerFit)]),
      arm("wording", "treatment", [a("wording-t", foundation, first)]),
      arm("strategy", "control", [
        a("strategy-c1", literal, lowerFit),
        c("strategy-c2", broad, rest),
      ]),
      arm("strategy", "treatment", [
        a("strategy-t1", foundation, first),
        c("strategy-t2", gap, mappedLeads.slice(1, 2)),
      ]),
      arm("provider", "control", [
        c("provider-c", foundation, mappedLeads.slice(0, 1)),
      ]),
      arm("provider", "treatment", [a("provider-t", foundation, first)]),
      arm("educational-ceiling", "control", []),
      arm("educational-ceiling", "treatment", [], seedIds.slice(0, 1)),
    ],
  };
}
export const acquisitionCases = [
  create(
    "verification",
    ["feedback", "heldout"],
    "coding agent execution feedback",
    "independent held-out regression check",
  ),
  create(
    "inference",
    ["latency", "capacity"],
    "LLM inference prefill decode latency",
    "KV cache batching memory",
  ),
  create(
    "quarks",
    ["definition", "flavors"],
    "quark particle foundations flavors",
    "color charge confinement evidence",
  ),
];
const advancedInput = CaseInput.parse({
  id: "quarks-advanced",
  topic: "Quark mixing symmetry",
  aliases: ["quark", "mixing", "flavor symmetry"],
  goal: "Explain how a flavor symmetry constrains quark mixing matrices.",
  seeds: [
    {
      id: "intro",
      title: "Fundamental particles",
      text: "Quarks are fundamental particles that make up protons and neutrons.",
    },
  ],
  leads: [],
  papers: [
    {
      id: "2701.00555v1",
      title: "Quark mixing symmetry",
      text: "A flavor symmetry constrains the allowed entries in a quark mixing matrix.",
    },
  ],
});
const advancedRubric = validateRubric(advancedInput, {
  id: advancedInput.id,
  outcomes: [
    {
      id: "constraint",
      alternatives: [
        [
          {
            source: "paper-0",
            version: 1,
            field: "description",
            start: 0,
            end: advancedInput.papers[0]?.text.length,
            exactText: advancedInput.papers[0]?.text,
          },
        ],
      ],
    },
  ],
});
acquisitionCases.push({
  input: advancedInput,
  rubric: advancedRubric,
  arms: [
    arm("educational-ceiling", "control", []),
    arm("educational-ceiling", "treatment", [], ["intro"]),
  ],
  relevantPapers: ["https://arxiv.org/abs/2701.00555v1"],
  relevantLeads: [],
  stratum: "synthetic-challenge",
});
