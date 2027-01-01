import { normalizeAssertion } from "./passages.policy.ts";

/** An explicit admission that source material omits information, not a claim about the world. */
export function sourceCoverageGap(statement: string): boolean {
  const text = normalizeAssertion(statement);
  const missing =
    /\b(?:is|are|was|were)\s+(?:not\s+(?:included|provided|reported|documented|specified|available|described)|missing|unavailable)\b/;
  const match = missing.exec(text);
  if (!match || match.index === undefined) return false;
  const subject = text.slice(0, match.index);
  const remainder = text.slice(match.index + match[0].length);
  const information =
    /\b(?:instructions?|details?|evidence|measurements?|methods?|results?|data|documentation|information|specifications?|analys[ei]s|examples?|estimates?|observations?|statistics|parameters?|figures?|records?)\b/;
  const sourceContext =
    /^\s*(?:in|by|from|within)\s+(?:(?:the|this|these|available|provided|published|current|original|source-provided)\s+)*(?:sources?|fixtures?|reports?|papers?|documents?|metadata|abstracts?|articles?|stud(?:y|ies)|documentation|repositories|datasets?)\b/;
  return (
    information.test(subject) &&
    (sourceContext.test(remainder) || remainder.trim() === "")
  );
}
