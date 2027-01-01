import { DocumentInput } from "@baymax/contracts/knowledge-opportunities";
export function validateCandidateDocument(value: unknown) {
  return DocumentInput.safeParse(value);
}
