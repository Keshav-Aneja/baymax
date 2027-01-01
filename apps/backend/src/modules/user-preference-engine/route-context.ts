import type { AppRuntime } from "../../bootstrap/runtime.ts";
import type { Auth } from "./http/auth.ts";
export interface RouteContext {
  readonly runtime: AppRuntime;
  readonly auth: Auth;
  readonly userId: string;
}
