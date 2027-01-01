import { Effect, Layer } from "effect";
import { Profiles } from "@baymax/user-preference-engine/services";
import { LearnerReader } from "@baymax/knowledge-opportunity-engine/learner-context";
import { OpportunityError } from "@baymax/knowledge-opportunity-engine/errors";

export const learnerReaderLayer = Layer.effect(
  LearnerReader,
  Effect.map(Profiles, (profiles) => ({
    read: (userId: string) =>
      profiles.context(userId).pipe(
        Effect.mapError(
          () =>
            new OpportunityError({
              kind: "StorageFailure",
              message: "Could not read learner context",
            }),
        ),
      ),
  })),
);
