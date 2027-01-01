import { Context, Effect, Layer } from "effect";
import { Repository } from "../../../ports/repository.ts";
import type {
  AssessmentQuestion,
  IntelligenceEvent,
} from "@baymax/contracts/user-preference-engine";
import { assessmentFeedback, registerQuestion } from "./assessment-events.ts";
import { recordEvent } from "../../events/application/record-event.ts";
import { attempt, withTime } from "../../../shared/application/operation.ts";
const makeAssessments = Effect.gen(function* () {
  const repository = yield* Repository;
  return {
    add: (userId: string, question: AssessmentQuestion) =>
      attempt("assessments.add", () =>
        repository.transaction(() =>
          registerQuestion(repository, userId, question),
        ),
      ),
    list: (userId: string) =>
      attempt("assessments.list", () =>
        repository
          .questions(userId)
          .map(({ id, conceptId, prompt, options }) => ({
            id,
            conceptId,
            prompt,
            options,
          })),
      ),
    answer: (
      userId: string,
      event: Extract<IntelligenceEvent, { type: "assessment.answered" }>,
    ) =>
      withTime("assessments.answer", (at) => {
        const feedback = assessmentFeedback(
          repository,
          userId,
          event.questionId,
          event.choiceIndex,
        );
        return {
          ...recordEvent(repository, { userId, actor: "user", event, at }),
          feedback,
        };
      }),
  };
});
export class Assessments extends Context.Tag("@baymax/Assessments")<
  Assessments,
  Effect.Effect.Success<typeof makeAssessments>
>() {
  static readonly layer = Layer.effect(this, makeAssessments);
}
