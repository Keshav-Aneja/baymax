import { Context, Effect, Layer } from "effect";
import { Repository } from "../../../ports/repository.ts";
import type { Topic } from "@baymax/contracts/user-preference-engine";
import { attempt } from "../../../shared/application/operation.ts";
const makeTopics = Effect.gen(function* () {
  const repository = yield* Repository;
  return {
    list: () => attempt("topics.list", () => repository.topics()),
    resolve: (name: string) =>
      attempt("topics.resolve", () => repository.resolve(name)),
    add: (topic: Topic) =>
      attempt("topics.add", () =>
        repository.transaction(() => repository.insertTopic(topic)),
      ),
  };
});
export class Topics extends Context.Tag("@baymax/Topics")<
  Topics,
  Effect.Effect.Success<typeof makeTopics>
>() {
  static readonly layer = Layer.effect(this, makeTopics);
}
