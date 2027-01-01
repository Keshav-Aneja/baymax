export function canonical(value: unknown): string {
  if (value === null || typeof value !== "object")
    return String(JSON.stringify(value));
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  return (
    "{" +
    Object.entries(value)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([key, entry]) => JSON.stringify(key) + ":" + canonical(entry))
      .join(",") +
    "}"
  );
}
