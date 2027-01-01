import {
  toPublicQuestion,
  toAssessmentAnswerResponse,
} from "./assessments.mappers.ts";
import { Context, Effect, Layer } from "effect";
import { Repository } from "../../ports/repository.ts";
import type {
  AssessmentQuestion,
  IntelligenceEvent,
} from "@baymax/contracts/user-preference-engine";
import {
  assessmentFeedback,
  registerQuestion,
} from "./assessment-events.handler.ts";
import { recordEvent } from "../events/record-event.handler.ts";
import { attempt, withTime } from "../../shared/operation.ts";
const makeAssessments = Effect.gen(function* () {
  const repository = yield* Repository;
  return {
    add: (userId: string, question: AssessmentQuestion) =>
      attempt("assessments.add", () =>
        repository.transaction((tx) => registerQuestion(tx, userId, question)),
      ),
    list: (userId: string) =>
      attempt("assessments.list", async () =>
        (await repository.questions(userId)).map(toPublicQuestion),
      ),
    answer: (
      userId: string,
      event: Extract<IntelligenceEvent, { type: "assessment.answered" }>,
    ) =>
      withTime("assessments.answer", async (at) => {
        const feedback = await assessmentFeedback(
          repository,
          userId,
          event.questionId,
          event.choiceIndex,
        );
        return toAssessmentAnswerResponse(
          await recordEvent(repository, { userId, actor: "user", event, at }),
          feedback,
        );
      }),
  };
});
export class Assessments extends Context.Tag("@baymax/Assessments")<
  Assessments,
  Effect.Effect.Success<typeof makeAssessments>
>() {
  static readonly layer = Layer.effect(this, makeAssessments);
}
