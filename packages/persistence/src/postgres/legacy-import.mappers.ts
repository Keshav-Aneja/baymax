import { legacyRow, validateLegacyJson } from "./legacy-import.validators.ts";
export function valuesFor(
  table: string,
  row: unknown,
  columns: readonly string[],
) {
  const data = legacyRow.parse(row);
  return columns.map((column) => {
    const value = data[column];
    if (value === undefined)
      throw new Error("Missing legacy column: " + column);
    return ["definition", "snapshot", "event"].includes(column)
      ? validateLegacyJson(table, value)
      : value;
  });
}
