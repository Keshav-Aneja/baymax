import { z } from "zod";
import {
  Source,
  Document,
  IngestionRun,
} from "@baymax/contracts/knowledge-opportunities";
const json = z.string().transform((value): unknown => JSON.parse(value));
export const sourceRow = z.object({ definition: json.pipe(Source) });
export const documentRow = z.object({ definition: json.pipe(Document) });
export const runRow = z.object({ definition: json.pipe(IngestionRun) });
export type SourceRow = z.infer<typeof sourceRow>;
export type DocumentRow = z.infer<typeof documentRow>;
export type RunRow = z.infer<typeof runRow>;
