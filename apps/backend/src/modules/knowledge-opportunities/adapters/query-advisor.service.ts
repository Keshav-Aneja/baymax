import { Effect, Layer } from "effect";
import { AgentClient } from "@baymax/clients/agent";
import { QueryAdvisor } from "@baymax/knowledge-opportunity-engine/query-advisor";
import { OpportunityError } from "@baymax/knowledge-opportunity-engine/errors";
import {
  QueryAdvice,
  type LearningIntent,
} from "@baymax/contracts/knowledge-opportunities";
import { queryAdvisorPrompt } from "./query-advisor.prompt.ts";
export const queryAdvisorLayer = Layer.effect(
  QueryAdvisor,
  Effect.map(AgentClient, (client) => ({
    enabled: true,
    advise: (intents: readonly LearningIntent[]) =>
      client
        .generateStructured({
          messages: [
            { role: "system", content: queryAdvisorPrompt },
            {
              role: "user",
              content: JSON.stringify(
                intents.slice(0, 10).map((i) => ({
                  id: i.id,
                  objective: i.objective,
                  query: i.query,
                })),
              ),
            },
          ],
          schema: QueryAdvice,
        })
        .pipe(
          Effect.mapError(
            () =>
              new OpportunityError({
                kind: "AcquisitionFailed",
                message: "Query advice unavailable",
              }),
          ),
        ),
  })),
);
