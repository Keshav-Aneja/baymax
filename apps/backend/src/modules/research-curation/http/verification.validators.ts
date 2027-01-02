import { VerificationRequest } from "@baymax/contracts/research-curation";
export const validateVerification = (value: unknown) =>
  VerificationRequest.parse(value);
