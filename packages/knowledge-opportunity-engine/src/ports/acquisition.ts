import { Context, Data, type Effect } from "effect";
import type {
  DocumentFormat,
  DocumentParser,
  ParsedDocument,
} from "@baymax/contracts/knowledge-opportunities";
export class AcquisitionError extends Data.TaggedError("AcquisitionError")<{
  readonly kind:
    | "provider-rate-limit"
    | "transport"
    | "invalid-data"
    | "extraction"
    | "unsupported-format"
    | "parser-unavailable";
}> {}
export interface AcquisitionAdapter {
  readonly quota: {
    enabled: boolean;
    dailyLimit: number;
    monthlyLimit: number;
    minimumIntervalMs: number;
  };
  readonly parsers: readonly DocumentParser[];
  read(input: {
    url: string;
    format: DocumentFormat;
    parser?: DocumentParser | undefined;
  }): Effect.Effect<
    { bodyDigest: string; document: ParsedDocument },
    AcquisitionError
  >;
}
export class AcquisitionProvider extends Context.Tag(
  "@baymax/AcquisitionProvider",
)<AcquisitionProvider, AcquisitionAdapter>() {}
