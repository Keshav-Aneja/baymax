import {
  DomainError,
  PersistenceError,
} from "@baymax/user-preference-engine/errors";
import { OpportunityError } from "@baymax/knowledge-opportunity-engine/errors";
import { Effect, Layer } from "effect";
import { MaterialAuthority } from "@baymax/learning-session-engine/authority";
import { LearningSessionError } from "@baymax/learning-session-engine/errors";
import { Profiles } from "@baymax/user-preference-engine/services";
import { Repository } from "@baymax/user-preference-engine/ports";
import {
  LearningPlanner,
  Discovery,
} from "@baymax/knowledge-opportunity-engine/services";
import { matchesCriterion } from "@baymax/research-curation-engine/policies/criterion-support";
import {
  phraseIn,
  relationTerms,
  normalizeSearch,
} from "@baymax/knowledge-opportunity-engine/policies/query-terms";
import { suspicious } from "@baymax/contracts/knowledge-opportunities/evidence-text";
import type { Criterion } from "@baymax/contracts/knowledge-opportunities";

const failure = (message: string, cause?: unknown) =>
  new LearningSessionError({
    kind:
      cause instanceof PersistenceError ||
      (cause instanceof OpportunityError && cause.kind === "StorageFailure")
        ? "StorageFailure"
        : "Conflict",
    message,
    cause,
  });
const repositoryFailure = (message: string, cause: unknown) =>
  new LearningSessionError({
    kind: cause instanceof DomainError ? "Conflict" : "StorageFailure",
    message,
    cause,
  });
const terms = (s: string) =>
  new Set(
    normalizeSearch(s)
      .split(" ")
      .filter(
        (w) =>
          w.length >= 4 &&
          ![
            "this",
            "that",
            "with",
            "from",
            "then",
            "what",
            "when",
            "does",
            "have",
          ].includes(w),
      )
      .map((w) => w.slice(0, 5)),
  );
/** A reviewed mapping is separately attested, but still needs a genuine
 * subject/relationship/object anchor in the exact admissible span. */
function reviewedEligible(
  c: Criterion,
  statement: string,
  aliases: readonly string[],
) {
  if (
    suspicious(statement) ||
    /\b(?:not provided|no evidence|missing information|might|perhaps|possibly|does not|do not|did not|cannot|never|untrue|false that)\b/i.test(
      statement,
    )
  )
    return false;
  if (c.relation === "defines") return matchesCriterion(c, statement);
  const anchors = [c.subject, ...aliases];
  if (
    !anchors.some((a) => phraseIn(statement, a)) ||
    !relationTerms[c.relation][2].test(statement) ||
    c.conditions.some((t) => !phraseIn(statement, t))
  )
    return false;
  if (!c.object) return true;
  const candidates = terms(c.object),
    actual = terms(statement);
  return (
    candidates.size > 0 &&
    [...candidates].filter((t) => actual.has(t)).length >=
      Math.min(2, candidates.size)
  );
}

export const materialAuthorityLayer = Layer.effect(
  MaterialAuthority,
  Effect.gen(function* () {
    const profiles = yield* Profiles,
      learning = yield* LearningPlanner,
      discovery = yield* Discovery,
      repository = yield* Repository;
    return {
      context: (ownerId: string) =>
        profiles
          .context(ownerId)
          .pipe(
            Effect.mapError((cause) =>
              failure("Could not read learner context", cause),
            ),
          ),
      inspect: (ownerId, material) =>
        Effect.gen(function* () {
          const context = yield* profiles.context(ownerId);
          const plan = yield* learning.objectivePlanByVersion(
            ownerId,
            material.planVersion,
          );
          if (!plan)
            return yield* Effect.fail(failure("Objective revision not found"));
          const question = yield* Effect.tryPromise({
            try: () => repository.question(ownerId, material.checkId),
            catch: (cause) =>
              repositoryFailure("Assessment question unavailable", cause),
          });
          const refs = [
            ...material.blocks.flatMap((b) => b.support),
            ...material.answerSupport,
          ];
          const checks = yield* Effect.forEach(
            refs,
            (ref) =>
              Effect.gen(function* () {
                const document = yield* discovery.allowedVersion(
                  ownerId,
                  context,
                  ref.documentId,
                  ref.documentVersion,
                );
                const criterion = plan.facets
                  .flatMap((f) => f.criteria)
                  .find((c) => c.id === ref.criterionId);
                if (
                  !document ||
                  !criterion ||
                  document.content.description?.slice(ref.start, ref.end) !==
                    ref.exactText ||
                  suspicious(ref.exactText)
                )
                  return yield* Effect.fail(
                    failure(
                      "Material reference not found in current allowed evidence",
                    ),
                  );
                const facet = plan.facets.find((f) =>
                  f.criteria.some((c) => c.id === ref.criterionId),
                );
                const targetIds = new Set([
                  material.conceptId,
                  ...(facet?.targetConceptIds ?? []),
                ]);
                const aliases = context.topics
                  .filter((t) => targetIds.has(t.id))
                  .flatMap((t) => [t.label, ...t.aliases])
                  .filter(
                    (a) =>
                      context.topics.filter((t) =>
                        [t.label, ...t.aliases].some(
                          (v) => normalizeSearch(v) === normalizeSearch(a),
                        ),
                      ).length === 1,
                  );
                return {
                  ref,
                  document,
                  rule: matchesCriterion(criterion, ref.exactText),
                  reviewedEligible: reviewedEligible(
                    criterion,
                    ref.exactText,
                    aliases,
                  ),
                };
              }),
            { concurrency: 2 },
          );
          return { context, plan, question, supports: checks };
        }).pipe(
          Effect.mapError((cause) =>
            cause instanceof LearningSessionError
              ? cause
              : failure(
                  "Could not validate approved material references",
                  cause,
                ),
          ),
        ),
      assessmentEvidence: (ownerId, eventId) =>
        Effect.tryPromise({
          try: () => repository.findEvidence(ownerId, eventId),
          catch: (cause) =>
            repositoryFailure(
              "Could not read committed assessment evidence",
              cause,
            ),
        }),
    };
  }),
);
