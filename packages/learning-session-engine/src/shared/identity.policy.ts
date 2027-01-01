import { createHash } from "node:crypto";
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value !== null && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, v]) => [k, canonical(v)]),
    );
  return value;
}
export function key(prefix: string, parts: unknown) {
  return (
    prefix +
    "-" +
    createHash("sha256")
      .update(JSON.stringify(canonical(parts)))
      .digest("hex")
      .slice(0, 32)
  );
}
export const normalize = (text: string) =>
  text.normalize("NFKC").toLowerCase().trim().replace(/\s+/g, " ");
