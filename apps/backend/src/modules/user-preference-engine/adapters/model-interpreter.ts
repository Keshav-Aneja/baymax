import { Effect } from "effect";
import { Interpretation } from "@baymax/contracts/user-preference-engine";
import type { AgentClientService } from "@baymax/clients/agent";
import type { PreferenceInterpreter } from "@baymax/user-preference-engine/ports/preference-interpreter";
import { DomainError } from "@baymax/user-preference-engine/errors";
import { preferenceExtractionPrompt } from "./preference-extraction.prompt.ts";

export function createModelInterpreter(
  client: AgentClientService,
): PreferenceInterpreter {
  return {
    interpret: (input) =>
      client
        .generateStructured({
          messages: [
            { role: "system", content: preferenceExtractionPrompt },
            { role: "user", content: input },
          ],
          schema: Interpretation,
        })
        .pipe(
          Effect.mapError(
            () =>
              new DomainError({
                kind: "InterpretationFailed",
                message:
                  "Could not interpret preferences. Use a simpler instruction or manual changes.",
              }),
          ),
        ),
  };
}
