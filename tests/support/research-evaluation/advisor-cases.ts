import { CaseInput, validateRubric } from "./learning.validators.ts";
import { learningCases } from "./learning-cases.ts";
import type { AdvisorInput } from "@baymax/contracts/research-curation";
import { evidenceSegments } from "@baymax/contracts/knowledge-opportunities/evidence-text";
import type { CaseInput as Input, Rubric } from "./learning.validators.ts";
export type AdvisorCase = {
  input: Input;
  rubric: Rubric;
  stratum: "development" | "synthetic-challenge";
};
const cache = CaseInput.parse({
  id: "cache-advice",
  topic: "Cache memory",
  aliases: ["cache memory", "concurrent requests", "batch size"],
  goal: "Explain how cache memory limits concurrent requests and how cache memory limits batch size.",
  seeds: [
    {
      id: "mention",
      title: "Cache memory and concurrent requests batch size",
      text: "Cache memory is used by a cache memory system during concurrent requests.",
    },
    {
      id: "concurrent",
      title: "Memory constraint",
      text: "Cache memory limits the number of concurrent requests because each active request occupies space.",
    },
    {
      id: "batch",
      title: "Space constraint",
      text: "Cache memory limits batch size because each request uses memory.",
    },
  ],
  leads: [],
  papers: [],
});
const cacheRubric = validateRubric(cache, {
  id: cache.id,
  outcomes: ["concurrent", "batch"].map((id) => {
    const note = cache.seeds.find((s) => s.id === id);
    if (!note) throw Error("Missing fixture");
    return {
      id,
      alternatives: [
        [
          {
            source: id,
            version: 1,
            field: "description",
            start: 0,
            end: note.text.length,
            exactText: note.text,
          },
        ],
      ],
    };
  }),
});
const original = learningCases
  .filter((c) => c.input.id === "inference" || c.input.id === "queues")
  .map((c) => ({ ...c, stratum: "synthetic-challenge" as const }));
export const advisorCases: AdvisorCase[] = [
  { input: cache, rubric: cacheRubric, stratum: "development" },
  ...original,
];
/** Private finite authorization: only original synthetic fields and exact passages from this case. */
export function approvedForCase(c: AdvisorCase, input: AdvisorInput) {
  const normalize = (t: string) =>
    t
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  const allowed = [c.input.topic, c.input.goal, ...c.input.aliases].map(
    normalize,
  );
  const allowedText = (s: string) =>
    allowed.some((t) => t.includes(normalize(s)));
  const criteria = input.kind === "group" ? input.criteria : [input.criterion];
  if (
    !criteria.every(
      (x) =>
        allowedText(x.subject) &&
        (x.object === undefined || allowedText(x.object)) &&
        x.conditions.every(allowedText),
    )
  )
    return false;
  if (input.kind === "rank") {
    const passages = new Set(
      c.input.seeds.flatMap((s) => evidenceSegments(s.text).map((p) => p.text)),
    );
    return input.candidates.every((p) => passages.has(p.text));
  }
  return true;
}
