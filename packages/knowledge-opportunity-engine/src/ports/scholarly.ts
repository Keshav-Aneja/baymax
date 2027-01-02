import { Context, type Effect } from "effect";
import type {
  ScholarlyProvider,
  ScholarlyResult,
  PaperIdentity,
} from "@baymax/contracts/knowledge-opportunities";
import type { SearchProviderError } from "./research-gateway.ts";
export interface ScholarlyQuota {
  provider: ScholarlyProvider;
  enabled: boolean;
  dailyLimit: number;
  monthlyLimit: number;
  minimumIntervalMs: number;
}
export type ScholarlyCall =
  | { kind: "discover"; query: string; limit: number }
  | { kind: "resolve"; identity: PaperIdentity }
  | { kind: "citations"; doi: string; direction: "references" | "citations" }
  | { kind: "access"; doi: string }
  | { kind: "status"; doi: string };
export interface ScholarlyAdapter {
  quota: ScholarlyQuota;
  execute(
    input: ScholarlyCall,
  ): Effect.Effect<ScholarlyResult, SearchProviderError>;
}
export class ScholarlyRegistry extends Context.Tag("@baymax/ScholarlyRegistry")<
  ScholarlyRegistry,
  Readonly<Record<ScholarlyProvider, ScholarlyAdapter>>
>() {}
