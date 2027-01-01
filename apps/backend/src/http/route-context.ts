import type { AppRuntime } from "../bootstrap/runtime.ts";
import type { Auth } from "./auth.ts";
export interface RouteContext {
  readonly runtime: AppRuntime;
  readonly auth: Auth;
  readonly userId: string;
}
