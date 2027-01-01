import { sourceRow, documentRow, runRow } from "./row.validators.ts";
import { toSource, toDocument, toRun } from "./row.mappers.ts";
export const decodeSource = sourceRow.transform(toSource);
export const decodeDocument = documentRow.transform(toDocument);
export const decodeRun = runRow.transform(toRun);
export const decodeSources = decodeSource.array();
export const decodeDocuments = decodeDocument.array();
export const decodeRuns = decodeRun.array();
