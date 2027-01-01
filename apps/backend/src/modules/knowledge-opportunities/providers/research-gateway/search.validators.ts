import { z } from "zod";
import { isPublicAddress } from "@baymax/clients/http";
import { DocumentInput } from "@baymax/contracts/knowledge-opportunities";
import { isIP } from "node:net";

const candidate = z.object({
  title: z.string().optional().nullable(),
  url: z.string(),
  robots_decision: z.unknown().optional(),
});
// Validate envelopes without trusting unknown result fields or snippets.
const list = z.array(z.unknown()).max(1000);
export const braveResponse = z.object({
  web: z.object({ results: list }).optional(),
});
export const exaResponse = z.object({ results: list });
export const searxResponse = z.object({
  results: list,
  unresponsive_engines: z.array(z.unknown()).optional(),
});
export function validateWebCandidate(value: unknown) {
  const parsed = candidate.safeParse(value);
  if (
    !parsed.success ||
    !parsed.data.title?.trim() ||
    parsed.data.robots_decision !== undefined
  )
    return undefined;
  const doc = DocumentInput.safeParse({
    canonicalUrl: parsed.data.url,
    title: parsed.data.title.trim().slice(0, 500),
    type: "article",
    access: "private",
    discoveryOnly: true,
  });
  if (!doc.success) return undefined;
  const url = new URL(doc.data.canonicalUrl);
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  // Never automatically fetch an arbitrary result; reject obvious non-public references too.
  if (
    url.protocol !== "https:" ||
    !host.includes(".") ||
    host.endsWith(".local") ||
    host.endsWith(".localhost") ||
    host === "localhost" ||
    (isIP(host) && !isPublicAddress(host))
  )
    return undefined;
  return doc.data;
}
