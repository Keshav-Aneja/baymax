import { normalizeAssertion } from "./passages.policy.ts";

const contraction = new Map([
  ["can't", "cannot"],
  ["don't", "do not"],
  ["doesn't", "does not"],
  ["didn't", "did not"],
  ["isn't", "is not"],
  ["aren't", "are not"],
  ["wasn't", "was not"],
  ["weren't", "were not"],
  ["won't", "will not"],
  ["couldn't", "could not"],
  ["wouldn't", "would not"],
  ["shouldn't", "should not"],
  ["hasn't", "has not"],
  ["haven't", "have not"],
  ["hadn't", "had not"],
]);
function thirdPerson(verb: string) {
  if (verb === "have") return "has";
  if (/[^aeiou]y$/.test(verb)) return verb.slice(0, -1) + "ies";
  if (/(?:[sxz]|ch|sh|o)$/.test(verb)) return verb + "es";
  return verb + "s";
}
function expand(text: string) {
  return normalizeAssertion(text)
    .replaceAll("’", "'")
    .replace(/\b[a-z]+n't\b/g, (word) => contraction.get(word) ?? word);
}
function positiveCounterparts(value: string): string[] {
  const text = expand(value);
  // Scoped qualifiers and multi-negation are not simple opposites.
  if (
    /\bnot\s+(?:only|always|necessarily|all|every|exactly|just|merely)\b/.test(
      text,
    )
  )
    return [];
  const negative =
    /\b(?:cannot|can not|does not|do not|did not|is not|are not|was not|were not|will not|could not|would not|should not|has not|have not|had not|never)\b/g;
  const hits = [...text.matchAll(negative)];
  if (hits.length !== 1) return [];
  const hit = hits[0];
  if (!hit || hit.index === undefined) return [];
  const before = text.slice(0, hit.index),
    after = text.slice(hit.index + hit[0].length);
  const phrase = hit[0];
  if (phrase === "does not" || phrase === "do not" || phrase === "did not") {
    const verb = /^\s+([a-z]+)\b/.exec(after);
    if (!verb?.[1]) return [];
    if (phrase === "did not") return []; // Do not guess an irregular past tense.
    const positiveVerb = phrase === "does not" ? thirdPerson(verb[1]) : verb[1];
    return [before + positiveVerb + after.slice(verb[0].length)];
  }
  const replacement =
    phrase === "cannot"
      ? "can"
      : phrase === "never"
        ? ""
        : phrase.replace(/ not$/, "");
  return [(before + replacement + after).replace(/\s+/g, " ").trim()];
}
/** Exact opposite polarity only; preserve entity, scope, quantities and all other wording. */
export function explicitOpposition(left: string, right: string) {
  const a = expand(left),
    b = expand(right);
  return (
    positiveCounterparts(a).includes(b) || positiveCounterparts(b).includes(a)
  );
}
