import { z } from "zod";

const requestSchema = z
  .object({
    url: z
      .instanceof(URL)
      .refine(
        (url) =>
          url.protocol === "https:" ||
          (url.protocol === "http:" &&
            ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)),
        "External API calls require HTTPS or loopback HTTP",
      )
      .refine(
        (url) => !url.username && !url.password,
        "Credentials must not be embedded in the URL",
      ),
    method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE"]),
    headers: z.record(z.string(), z.string()).optional(),
    body: z.unknown().optional(),
    timeoutMs: z.number().int().min(1).max(120_000).default(20_000),
    maxResponseBytes: z.number().int().min(1).max(10_000_000).optional(),
  })
  .refine(
    (request) => request.method !== "GET" || request.body === undefined,
    "GET requests cannot have a body",
  );

export type JsonRequest = z.input<typeof requestSchema>;
export function validateJsonRequest(input: unknown) {
  return requestSchema.parse(input);
}
