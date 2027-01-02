import { Context, type Effect } from "effect";
import type { GatewayCapability } from "@baymax/contracts/knowledge-opportunities";
import type {
  GithubDocumentLicense,
  GithubDocumentRequest,
} from "@baymax/contracts/knowledge-opportunities/session-research";
import type { SearchProviderError } from "./research-gateway.ts";

export interface GithubDocumentReader {
  readonly quota: Pick<
    GatewayCapability,
    "enabled" | "dailyLimit" | "monthlyLimit" | "minimumIntervalMs"
  >;
  readonly publicRepository?: (
    request: GithubDocumentRequest,
  ) => Effect.Effect<true, SearchProviderError>;
  readonly license: (
    request: GithubDocumentRequest,
  ) => Effect.Effect<
    { license: GithubDocumentLicense; url: string; sha256?: string },
    SearchProviderError
  >;
  readonly fragment: (
    request: GithubDocumentRequest,
    license: GithubDocumentLicense,
  ) => Effect.Effect<
    { text: string; blobSha: string; sha256?: string },
    SearchProviderError
  >;
}
export class GithubDocumentProvider extends Context.Tag(
  "@baymax/GithubDocumentProvider",
)<GithubDocumentProvider, GithubDocumentReader>() {}

export class GithubRawDocumentProvider extends Context.Tag(
  "@baymax/GithubRawDocumentProvider",
)<GithubRawDocumentProvider, GithubDocumentReader>() {}
