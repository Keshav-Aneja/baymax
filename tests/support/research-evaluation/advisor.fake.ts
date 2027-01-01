import { Effect, Layer } from "effect";
import {
  AgentClient,
  AgentClientError,
  type StructuredRequest,
} from "@baymax/clients/agent";
import {
  AdvisorInput,
  type AdvisorInput as Input,
} from "@baymax/contracts/research-curation";
export type Reply = (input: Input) => unknown;
export function fakeAdvisorClient(
  reply: Reply,
  requests: Input[],
  delayMs = 0,
) {
  return Layer.succeed(AgentClient, {
    generateDecision: () =>
      Effect.fail(new AgentClientError({ kind: "invalid-configuration" })),
    generateStructured: <A>(request: StructuredRequest<A>) =>
      Effect.gen(function* () {
        const user = request.messages.find((m) => m.role === "user");
        const input = yield* Effect.try({
          try: () => AdvisorInput.parse(JSON.parse(user?.content ?? "")),
          catch: () => new AgentClientError({ kind: "invalid-output" }),
        });
        requests.push(input);
        if (delayMs) yield* Effect.sleep(delayMs);
        return yield* Effect.try({
          try: () => request.schema.parse(reply(input)),
          catch: () => new AgentClientError({ kind: "invalid-output" }),
        });
      }),
  });
}
export function deterministicReply(input: Input) {
  if (input.kind === "group") {
    const groups = new Map<string, string[]>();
    for (const c of input.criteria) {
      const key = JSON.stringify([c.subject, c.relation, c.conditions]);
      groups.set(key, [...(groups.get(key) ?? []), c.id]);
    }
    return {
      kind: "group",
      groups: [...groups.values()].map((criterionIds) => ({ criterionIds })),
    };
  }
  const terms = (v: string) => v.toLowerCase().match(/[a-z0-9]{4,}/g) ?? [];
  const subject = terms(input.criterion.subject),
    object = terms(input.criterion.object ?? "");
  return {
    kind: "rank",
    items: input.candidates.map((p) => {
      const text = p.text.toLowerCase(),
        matches = object.filter((word) => text.includes(word)).length;
      const relation =
        /\b(?:limits?|constrains?|causes?|reduces?|increases?|triggers?|depends|differs?|defines?|mediates?|prevents?|admits?|is|are)\b/.test(
          text,
        );
      const hasSubject = subject.some((w) => text.includes(w));
      const fit =
        hasSubject && relation && matches >= Math.min(2, object.length)
          ? "direct"
          : hasSubject && matches > 0
            ? "partial"
            : hasSubject
              ? "mention"
              : "unrelated";
      return { id: p.id, fit, level: "unknown" };
    }),
  };
}
