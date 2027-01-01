import type { SourceRow, DocumentRow, RunRow } from "./row.validators.ts";
export const toSource = (row: SourceRow) => row.definition;
export const toDocument = (row: DocumentRow) => row.definition;
export const toRun = (row: RunRow) => row.definition;
