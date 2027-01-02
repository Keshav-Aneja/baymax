import { Context, Effect, Layer } from "effect";
import type {
  SemanticDecisions,
  ResearchBudget,
  VerificationMode,
} from "@baymax/contracts/research-curation";
import { ResearchError } from "../shared/errors.ts";
import type { PlannerReservation } from "./research-planner.ts";
export type VerificationPairInput = {
  pairId: string;
  statement: string;
  text: string;
};
export interface VerificationModelService {
  readonly identity: string;
  reserve(
    pairs: readonly VerificationPairInput[],
    budget: ResearchBudget,
  ): PlannerReservation | undefined;
  assess(
    pairs: readonly VerificationPairInput[],
    reservation: PlannerReservation,
  ): Effect.Effect<SemanticDecisions, ResearchError>;
}
export class VerificationModel extends Context.Tag("@baymax/VerificationModel")<
  VerificationModel,
  VerificationModelService
>() {}
export const noVerificationModel = Layer.succeed(VerificationModel, {
  identity: "disabled",
  reserve: () => undefined,
  assess: () =>
    Effect.fail(
      new ResearchError({
        kind: "InvalidInput",
        message: "Verification model is not configured",
      }),
    ),
});
export const verificationPolicyVersion = "verification-v1";
export function verificationIdentity(mode: VerificationMode, model: string) {
  return mode === "semantic"
    ? verificationPolicyVersion + ":" + model
    : verificationPolicyVersion + ":literal";
}
