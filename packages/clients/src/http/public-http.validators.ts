import { z } from "zod";
import ipaddr from "ipaddr.js";

const publicRequest = z.object({
  url: z
    .instanceof(URL)
    .refine(
      (url) =>
        url.protocol === "https:" &&
        !url.username &&
        !url.password &&
        (!url.port || url.port === "443"),
      "Public acquisition requires HTTPS",
    ),
  etag: z.string().max(1024).optional(),
  accept: z
    .string()
    .max(200)
    .default("application/xml, application/json, text/xml"),
  maxBytes: z.number().int().min(1).max(5_000_000).default(2_000_000),
  timeoutMs: z.number().int().min(100).max(30_000).default(15_000),
});
export type PublicRequest = z.input<typeof publicRequest>;
export const validatePublicRequest = (input: unknown) =>
  publicRequest.parse(input);

export function isPublicAddress(address: string): boolean {
  try {
    return ipaddr.process(address).range() === "unicast";
  } catch {
    return false;
  }
}
