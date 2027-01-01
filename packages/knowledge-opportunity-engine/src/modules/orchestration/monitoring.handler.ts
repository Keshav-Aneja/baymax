import { Effect } from "effect";
import type {
  DiscoveryRun,
  MonitorRequest,
} from "@baymax/contracts/knowledge-opportunities";
import { Sources } from "../sources/sources.service.ts";
import { SourceIntelligence } from "../source-intelligence/source-intelligence.service.ts";
import { dueSources, recordIngestion } from "./orchestration.policy.ts";
export function monitorSources(
  userId: string,
  input: MonitorRequest,
  run: DiscoveryRun,
) {
  return Effect.gen(function* () {
    const sources = yield* Sources;
    const intelligence = yield* SourceIntelligence;
    const due = dueSources(
      yield* sources.list(userId),
      run.startedAt,
      input.maxSources,
    );
    for (const source of due) {
      run.metrics.sourcePolls++;
      const result = yield* Effect.either(sources.sync(userId, source.id));
      if (result._tag === "Left") {
        run.metrics.sourceFailures++;
        run.errors.push({ stage: "source-sync", code: result.left.kind });
        continue;
      }
      recordIngestion(run, result.right);
      if (
        result.right.status === "succeeded" &&
        (source.definition.kind === "crossref" ||
          source.definition.kind === "arxiv")
      ) {
        const evaluation = yield* Effect.either(
          intelligence.evaluate(userId, {
            sourceId: source.id,
            topic: source.definition.query.slice(0, 240),
          }),
        );
        if (evaluation._tag === "Left")
          run.errors.push({
            stage: "source-evaluate",
            code: evaluation.left.kind,
          });
      }
    }
    yield* intelligence.discover(userId);
  });
}
