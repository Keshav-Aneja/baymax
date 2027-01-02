import { OpportunityError } from "@baymax/knowledge-opportunity-engine/errors";
import {
  RoutingPlanInput,
  ExecutionApproval,
} from "@baymax/contracts/knowledge-opportunities";
export function validateRoutingPlan(value: unknown) {
  if (value && typeof value === "object") {
    for (const key of ["permittedProviders", "authorizedDocuments"] as const) {
      const field: unknown = Reflect.get(value, key);
      if (
        Array.isArray(field) &&
        field.length > (key === "permittedProviders" ? 15 : 3)
      )
        throw new OpportunityError({
          kind: "InvalidInput",
          message: "Routing request exceeds array limits",
        });
    }
  }
  return RoutingPlanInput.parse(value);
}
export const validateRoutingApproval = (value: unknown) =>
  ExecutionApproval.parse(value);
