import { Layer, ManagedRuntime } from "effect";
import { sqliteLayer } from "@baymax/persistence";
import { servicesLayer } from "@baymax/user-intelligence/services";
import type { PreferenceInterpreter } from "@baymax/user-intelligence/policies/preferences";

export function createRuntime(path: string, model?: PreferenceInterpreter) {
  return ManagedRuntime.make(
    servicesLayer(model).pipe(Layer.provide(sqliteLayer(path))),
  );
}
export type AppRuntime = ReturnType<typeof createRuntime>;
