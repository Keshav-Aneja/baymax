import { Effect, Either } from "effect";
import {
  Topics,
  Profiles,
  Events,
  type Services,
} from "@baymax/user-intelligence/services";
import type { IntelligenceError } from "@baymax/user-intelligence/errors";
import { scheduledConsolidation as schedule } from "@baymax/user-intelligence/scheduler";
import type { Actor, IntelligenceEvent, Topic } from "@baymax/contracts";
import { createRuntime } from "../bootstrap/runtime.ts";
import { createServer as createHttpServer } from "../server.ts";
import type { ServerConfig } from "../http/auth.ts";

export class TestRepository {
  readonly runtime;
  constructor(path: string) {
    this.runtime = createRuntime(path);
  }
  run<A>(effect: Effect.Effect<A, IntelligenceError, Services>): A {
    const result = this.runtime.runSync(Effect.either(effect));
    if (Either.isLeft(result)) throw result.left;
    return result.right;
  }
  // The scoped SQLite finalizer is synchronous; use async cleanup in test teardown.
  close() {
    return this.runtime.dispose();
  }
  topics() {
    return this.run(Effect.flatMap(Topics, (s) => s.list()));
  }
  addTopic(topic: Topic) {
    return this.run(Effect.flatMap(Topics, (s) => s.add(topic)));
  }
  resolve(name: string) {
    return this.run(Effect.flatMap(Topics, (s) => s.resolve(name)));
  }
  profile(userId: string, version?: number) {
    return this.run(Effect.flatMap(Profiles, (s) => s.get(userId, version)));
  }
  build(userId: string, version?: number) {
    return this.run(
      Effect.flatMap(Profiles, (s) => s.context(userId, version)),
    );
  }
  record(userId: string, actor: Actor, event: IntelligenceEvent) {
    return this.run(
      Effect.flatMap(Events, (s) => s.record(userId, actor, event)),
    );
  }
  evidence(userId: string, limit?: number) {
    return this.run(Effect.flatMap(Events, (s) => s.evidence(userId, limit)));
  }
  findEvidence(userId: string, id: string) {
    return this.run(Effect.flatMap(Events, (s) => s.find(userId, id)));
  }
}
export function createServer(fixture: TestRepository, config: ServerConfig) {
  return createHttpServer(fixture.runtime, config);
}
export function scheduledConsolidation(
  fixture: TestRepository,
  userId: string,
  at?: Date,
) {
  return fixture.run(schedule(userId, at));
}
