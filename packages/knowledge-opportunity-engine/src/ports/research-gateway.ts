import { Context, Data, Effect } from "effect";
import type {
  DocumentInput,
  PaperRecord,
  GatewayCapability,
  SearchProvider,
  ToolExecution,
} from "@baymax/contracts/knowledge-opportunities";

export class SearchProviderError extends Data.TaggedError(
  "SearchProviderError",
)<{ readonly kind: "transport" | "invalid-data" | "provider-rate-limit" }> {}
export interface SearchAdapter {
  readonly capability: GatewayCapability;
  readonly searchPapers?: (
    query: string,
    limit: number,
  ) => Effect.Effect<readonly PaperRecord[], SearchProviderError>;
  readonly search: (
    query: string,
    limit: number,
  ) => Effect.Effect<readonly DocumentInput[], SearchProviderError>;
}
export class SearchRegistry extends Context.Tag("@baymax/SearchRegistry")<
  SearchRegistry,
  Readonly<Record<SearchProvider, SearchAdapter>>
>() {}
export interface GatewayLedger {
  reserve(
    execution: ToolExecution,
    capability: Pick<
      GatewayCapability,
      "enabled" | "dailyLimit" | "monthlyLimit" | "minimumIntervalMs"
    >,
  ): Promise<ToolExecution>;
  finish(execution: ToolExecution): Promise<void>;
  history(userId: string): Promise<ToolExecution[]>;
}
export class ToolLedger extends Context.Tag("@baymax/ResearchToolLedger")<
  ToolLedger,
  GatewayLedger
>() {}
