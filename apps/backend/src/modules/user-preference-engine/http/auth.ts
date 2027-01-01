import { timingSafeEqual } from "node:crypto";
import type { FastifyRequest } from "fastify";
import type { Actor } from "@baymax/contracts/user-preference-engine";
import { DomainError } from "@baymax/user-preference-engine/errors";

import {
  validateServerConfig,
  extractBearerToken,
  type ServerConfig,
} from "./auth.validators.ts";
export type { ServerConfig };
function equal(a: string, b: string): boolean {
  return (
    Buffer.byteLength(a) === Buffer.byteLength(b) &&
    timingSafeEqual(Buffer.from(a), Buffer.from(b))
  );
}
export function createAuth(config: ServerConfig) {
  validateServerConfig(config);
  function actor(req: FastifyRequest): Actor {
    const token = extractBearerToken(req.headers.authorization);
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
