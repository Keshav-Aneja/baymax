import { Layer } from "effect";
import type { PreferenceInterpreter } from "../domain/preferences.ts";
import { Topics } from "./topics-service.ts";
import { Profiles } from "./profiles-service.ts";
import { Events } from "./events-service.ts";
import { Assessments } from "./assessments-service.ts";
import { Preferences, preferenceLayer } from "./preferences-service.ts";
export { Topics, Profiles, Events, Assessments, Preferences };
export type Services = Topics | Profiles | Events | Assessments | Preferences;

export function servicesLayer(model?: PreferenceInterpreter) {
  return Layer.mergeAll(
    Topics.layer,
    Profiles.layer,
    Events.layer,
    Assessments.layer,
    preferenceLayer(model).pipe(Layer.provide(Profiles.layer)),
  );
}
