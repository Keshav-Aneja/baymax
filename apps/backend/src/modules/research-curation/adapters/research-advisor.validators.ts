import {
  AdvisorInput,
  type AdvisorInput as Input,
} from "@baymax/contracts/research-curation";
import { validateAdvice } from "@baymax/research-curation-engine/policies/advice";
export const validateAdvisorInput = (raw: unknown) =>
  AdvisorInput.safeParse(raw);
export const validateAdvisorOutput = (input: Input, raw: unknown) =>
  validateAdvice(input, raw);
