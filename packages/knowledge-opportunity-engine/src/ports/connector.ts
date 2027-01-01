import { Context, Data, Effect } from "effect";
import type {
  DocumentInput,
  Source,
  SourceCapabilities,
  SourceKind,
} from "@baymax/contracts/knowledge-opportunities";

export class AcquisitionError extends Data.TaggedError("AcquisitionError")<{
  readonly kind:
    | "unsupported"
    | "transport"
    | "invalid-data"
    | "budget"
    | "provider-rate-limit";
}> {}
export interface SyncBatch {
  readonly documents: readonly DocumentInput[];
  readonly cursor?: string;
  readonly etag?: string;
}
export interface SourceConnector {
  readonly capabilities: SourceCapabilities;
  readonly sync: (source: Source) => Effect.Effect<SyncBatch, AcquisitionError>;
}
export class Connectors extends Context.Tag("@baymax/SourceConnectors")<
  Connectors,
  Readonly<Record<SourceKind, SourceConnector>>
>() {}
