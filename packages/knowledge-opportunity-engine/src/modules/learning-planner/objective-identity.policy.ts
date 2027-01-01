import { createHash } from "node:crypto";

export function normalizeObjective(text: string) {
  return text.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
}

export function objectiveKey(prefix: string, parts: unknown) {
  return (
    prefix +
    "-" +
    createHash("sha256")
      .update(JSON.stringify(parts))
      .digest("hex")
      .slice(0, 32)
  );
}
