import { GatewaySearchInput } from "@baymax/contracts/knowledge-opportunities";
export const validateGatewaySearch = (value: unknown) =>
  GatewaySearchInput.parse(value);
