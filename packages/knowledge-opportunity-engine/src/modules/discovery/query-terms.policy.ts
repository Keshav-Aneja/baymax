import type { Criterion } from "@baymax/contracts/knowledge-opportunities";

/** Search cues are deliberately weaker than the criterion support rules. */
export const relationTerms: Record<
  Criterion["relation"],
  readonly [string, string, RegExp]
> = {
  defines: ["definition", "meaning", /\b(?:is|are|means|refers to)\b/i],
  "part-of": [
    "components",
    "structure",
    /\b(?:part of|component|consists of|made of)\b/i,
  ],
  causes: [
    "cause",
    "mechanism",
    /\b(?:caus\w*|trigger\w*|leads? to|results? in|because|enabl\w*)\b/i,
  ],
  constrains: [
    "limit",
    "capacity",
    /\b(?:limit\w*|constrain\w*|restrict\w*|bound\w*)\b/i,
  ],
  distinguishes: [
    "comparison",
    "difference",
    /\b(?:differ\w*|whereas|while|compared|unlike|versus)\b/i,
  ],
  illustrates: [
    "example",
    "demonstration",
    /\b(?:example|instance|suppose|consider)\b/i,
  ],
  observes: [
    "observation",
    "measurement",
    /\b(?:observ\w*|measur\w*|record\w*|detect\w*|experiment\w*)\b/i,
  ],
  "supports-inference": [
    "evidence",
    "result",
    /\b(?:support\w*|indicat\w*|suggest\w*|consistent with)\b/i,
  ],
  applies: ["use", "application", /\b(?:appl\w*|uses?|used|using)\b/i],
  qualifies: [
    "conditions",
    "limitations",
    /\b(?:only|when|under|depend\w*|limited|except)\b/i,
  ],
};
export const normalizeSearch = (value: string) =>
  value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
export function phraseIn(text: string, phrase: string) {
  const normalized = normalizeSearch(phrase).replace(/^(?:a|an|the) /, "");
  if (!normalized) return false;
  const last = normalized.split(" ").at(-1) ?? "";
  const alternative =
    last.length >= 4 && /^[a-z]+$/.test(last)
      ? last.endsWith("s") && !/(?:ss|is|us)$/.test(last)
        ? normalized.slice(0, -1)
        : last.endsWith("s")
          ? normalized
          : normalized + "s"
      : normalized;
  const source = " " + normalizeSearch(text) + " ";
  return [normalized, alternative].some((term) =>
    source.includes(" " + term + " "),
  );
}
