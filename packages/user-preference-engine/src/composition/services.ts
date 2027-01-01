import { Layer } from "effect";
import type { PreferenceInterpreter } from "../modules/preferences/preferences.policy.ts";
import { Topics } from "../modules/topics/topics.service.ts";
import { Profiles } from "../modules/profiles/profiles.service.ts";
import { Events } from "../modules/events/events.service.ts";
import { Assessments } from "../modules/knowledge/assessments.service.ts";
import {
  Preferences,
  preferenceLayer,
} from "../modules/preferences/preferences.service.ts";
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
