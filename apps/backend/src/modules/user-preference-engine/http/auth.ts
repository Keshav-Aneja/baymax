import { timingSafeEqual } from "node:crypto";
import type { FastifyRequest } from "fastify";
import { Id, type Actor } from "@baymax/contracts/user-preference-engine";
import { DomainError } from "@baymax/user-preference-engine/errors";

export interface ServerConfig {
  userId: string;
  userToken: string;
  agentToken?: string;
}
function equal(a: string, b: string): boolean {
  return (
    Buffer.byteLength(a) === Buffer.byteLength(b) &&
    timingSafeEqual(Buffer.from(a), Buffer.from(b))
  );
}
export function createAuth(config: ServerConfig) {
  Id.parse(config.userId);
  if (
    config.userToken.length < 24 ||
    (config.agentToken !== undefined &&
      (config.agentToken.length < 24 ||
        equal(config.userToken, config.agentToken)))
  )
    throw new Error("Configure distinct tokens of at least 24 characters");
  function actor(req: FastifyRequest): Actor {
    const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1] ?? "";
    if (equal(token, config.userToken)) return "user";
    if (config.agentToken && equal(token, config.agentToken)) return "agent";
    throw new DomainError({
      kind: "Unauthorized",
      message: "A valid local access token is required",
    });
  }
  function owner(req: FastifyRequest): void {
    if (actor(req) !== "user")
      throw new DomainError({
        kind: "Forbidden",
        message: "User authority required",
      });
  }
  return { actor, owner };
}
export type Auth = ReturnType<typeof createAuth>;
