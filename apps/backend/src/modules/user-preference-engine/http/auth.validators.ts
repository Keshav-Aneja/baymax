import { Id } from "@baymax/contracts/user-preference-engine";
export interface ServerConfig {
  userId: string;
  userToken: string;
  agentToken?: string;
}
export function validateServerConfig(config: ServerConfig): void {
  Id.parse(config.userId);
  if (
    config.userToken.length < 24 ||
    (config.agentToken !== undefined &&
      (config.agentToken.length < 24 || config.userToken === config.agentToken))
  )
    throw new Error("Configure distinct tokens of at least 24 characters");
}
export function extractBearerToken(authorization: string | undefined): string {
  return authorization?.match(/^Bearer (.+)$/)?.[1] ?? "";
}
