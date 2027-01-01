import { CaseInput, validateRubric } from "./learning.validators.ts";

// Original synthetic summaries. Provider identifiers exist only in the rejecting replay.
type Note = [string, string, string];
function scenario(
  id: string,
  topic: string,
  aliases: string[],
  goal: string,
  seeds: Note[],
  advanced: string[],
  labels: Record<string, string[][]>,
  leadTerm = topic,
) {
  const input = CaseInput.parse({
    id,
    topic,
    aliases,
    goal,
    seeds: seeds.map(([id, title, text]) => ({ id, title, text })),
    leads: [
      "proceedings",
      "methods",
      "conference",
      "appendix",
      "bibliography",
      "index",
    ].map((word, i) => ({
      id: "10.1234/" + id + "-" + i,
      title: leadTerm + " " + word,
    })),
    papers: advanced.map((text, i) => ({
      id: "2401." + String(i + 1).padStart(5, "0") + "v1",
      title:
        topic + " " + ["measurements", "analysis", "study", "applications"][i],
      text,
    })),
  });
  const rubric = validateRubric(input, {
    id,
    outcomes: Object.entries(labels).map(([id, sets]) => ({
      id,
      alternatives: sets.map((group) =>
        group.map((source) => {
          const seed = input.seeds.find((s) => s.id === source);
          if (!seed) throw new Error("Unknown label source");
          return {
            source,
            version: 1,
            field: "description",
            start: 0,
            end: seed.text.length,
            exactText: seed.text,
          };
        }),
      ),
    })),
  });
  return { input, rubric };
}

export const learningCases = [
  scenario(
    "quarks",
    "Understanding quarks",
    [
      "quark",
      "quarks",
      "gluons",
      "color charge",
      "confinement",
      "hadrons",
      "deep inelastic scattering",
    ],
    "Explain what quarks are, their flavors and color charge, confinement and the experimental evidence for quarks.",
    [
      [
        "definition",
        "Constituents of ordinary matter",
        "Quarks are fundamental particles that make up protons and neutrons.",
      ],
      [
        "flavors",
        "Particle families",
        "Quarks come in six flavors including up and down.",
      ],
      [
        "color",
        "Electric and strong interactions",
        "The color charge of quarks differs from electric charge.",
      ],
      [
        "binding",
        "Why particles stay together",
        "Gluons mediate the strong interaction between quarks.",
      ],
      [
        "confinement",
        "Bound states",
        "Confinement prevents observation of isolated quarks.",
      ],
      [
        "experiment",
        "Probing protons",
        "Deep inelastic scattering provided evidence for constituents inside protons.",
      ],
    ],
    [
      "The paper compares quark mixing matrices under a flavor symmetry.",
      "The analysis fits mixing angles for quarks in a specialized symmetry model.",
      "The study compares two calculations of heavy quark spectra.",
      "The authors report a numerical fit for quark mixing parameters.",
    ],
    {
      definition: [["definition"]],
      flavors: [["flavors"]],
      charge: [["color"]],
      confinement: [["binding", "confinement"]],
      experiment: [["experiment"]],
    },
  ),
  scenario(
    "inference",
    "LLM inference engineering",
    [
      "prefill",
      "decode",
      "KV cache",
      "continuous batching",
      "quantization",
      "speculative decoding",
      "latency",
      "throughput",
    ],
    "Explain latency, throughput and cost in LLM inference, including KV cache limits, continuous batching, quantization and speculative decoding.",
    [
      [
        "latency",
        "Serving latency",
        "Prefill affects time to first token while decode affects latency between generated tokens.",
      ],
      [
        "capacity",
        "Concurrent requests",
        "KV cache memory limits the number of concurrent requests in a serving batch.",
      ],
      [
        "batching",
        "Scheduling token generation",
        "Continuous batching admits and retires requests between decoding iterations.",
      ],
      [
        "weights",
        "Weight precision",
        "Quantization reduces weight memory but can change model accuracy.",
      ],
      [
        "draft",
        "Two model serving",
        "Speculative decoding proposes draft tokens for a target model to verify.",
      ],
      [
        "cost",
        "Workload dependence",
        "The cost per token depends on workload and throughput under a latency target.",
      ],
    ],
    [
      "The LLM inference engineering team categorized engine bugs. The inference engineering study lists compiler issues.",
      "The LLM inference study records browser deployment defects.",
      "The engineering team measured LLM inference startup errors.",
      "The LLM inference engine reuses the KV cache.",
    ],
    {
      latency: [["latency"]],
      capacity: [["capacity"]],
      batching: [["batching"]],
      quantization: [["weights"]],
      draft: [["draft"]],
      cost: [["cost"]],
    },
  ),
  scenario(
    "verification",
    "Closing the AI verification loop",
    [
      "coding agent",
      "execution feedback",
      "verifier",
      "regression tests",
      "held-out tests",
    ],
    "Explain how coding agents use execution feedback, independent regression tests, test limitations and retry limits to correct errors.",
    [
      [
        "feedback",
        "Repair with execution feedback",
        "A coding agent uses failing test output to guide its next correction.",
      ],
      [
        "heldout",
        "Independent verification",
        "Independent held-out tests can detect repairs that only satisfy visible tests.",
      ],
      [
        "validity",
        "Regression test design",
        "Regression tests that require a particular implementation can reject correct solutions.",
      ],
      [
        "audit",
        "Evaluation integrity",
        "An independent verifier checks for contamination of the evaluation data.",
      ],
    ],
    [],
    {
      feedback: [["feedback"]],
      independence: [["heldout"]],
      validity: [["validity"]],
      audit: [["audit"]],
      stopping: [],
    },
    "Verification of unrelated medical indexing",
  ),
  scenario(
    "queues",
    "Queue redelivery",
    ["queue", "acknowledgement", "message delivery"],
    "Explain why a queue delivers the same message again after a missed acknowledgement.",
    [
      [
        "timeout",
        "Queue redelivery after timeout",
        "In this queue, an expired acknowledgement deadline triggers another delivery of the same message.",
      ],
      [
        "copy",
        "Queue duplicate delivery",
        "In this queue, an expired acknowledgement deadline triggers another delivery of the same message.",
      ],
      ["hedge", "Queue hypotheses", "A queue may redeliver a message."],
    ],
    ["This queue redelivery study reports throughput measurements."],
    { cause: [["timeout"], ["copy"]] },
  ),
];
