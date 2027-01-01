import { validateWebCandidate } from "./search.validators.ts";
import type { DocumentInput } from "@baymax/contracts/knowledge-opportunities";
export function webCandidates(
  results: readonly unknown[],
  limit: number,
): DocumentInput[] {
  return results
    .flatMap((value) => {
      const document = validateWebCandidate(value);
      return document ? [document] : [];
    })
    .slice(0, limit);
}
