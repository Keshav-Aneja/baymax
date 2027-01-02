import { Context, type Effect } from "effect";
import type {
  EmergingProvider,
  EmergingResult,
  HackerNewsFeed,
} from "@baymax/contracts/knowledge-opportunities";
import type { SearchProviderError } from "./research-gateway.ts";
export type EmergingCall =
  | { kind: "github" | "bluesky"; query: string; limit: number }
  | { kind: "github-project" | "github-release"; project: string }
  | {
      kind: "context7";
      query: string;
      library?: string | undefined;
      version?: string | undefined;
      limit: number;
    }
  | { kind: "hn-feed"; feed: HackerNewsFeed; limit: number }
  | { kind: "hn-item"; id: number; filter?: string | undefined }
  | { kind: "rss"; url: string; limit: number };
export interface EmergingAdapter {
  readonly quota: {
    provider: EmergingProvider;
    enabled: boolean;
    dailyLimit: number;
    monthlyLimit: number;
    minimumIntervalMs: number;
  };
  execute(
    input: EmergingCall,
  ): Effect.Effect<EmergingResult, SearchProviderError>;
}
export class EmergingRegistry extends Context.Tag("@baymax/EmergingRegistry")<
  EmergingRegistry,
  Readonly<Record<EmergingProvider, EmergingAdapter>>
>() {}
