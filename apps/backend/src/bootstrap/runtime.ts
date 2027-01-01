import { Layer, ManagedRuntime } from "effect";
import { sqliteLayer } from "@baymax/persistence/user-preference-engine";
import { servicesLayer } from "@baymax/user-preference-engine/services";
import type { PreferenceInterpreter } from "@baymax/user-preference-engine/policies/preferences";

export function createRuntime(path: string, model?: PreferenceInterpreter) {
  return ManagedRuntime.make(
    servicesLayer(model).pipe(Layer.provide(sqliteLayer(path))),
  );
}
export type AppRuntime = ReturnType<typeof createRuntime>;
