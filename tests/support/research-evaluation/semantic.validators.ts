import { z } from "zod";

const id = z.string().min(1).max(200);
const reason = z.string().min(1).max(600);
export const SemanticVerdict = z
  .object({
    findings: z.array(
      z
        .object({
          id,
          verdict: z.enum(["satisfied", "missed", "uncertain"]),
          reason,
        })
        .strict(),
    ),
    claims: z.array(
      z
        .object({
          id,
          evidence: z.enum([
            "entailed",
            "unsupported",
            "contradicted",
            "uncertain",
          ]),
          relevance: z.enum(["relevant", "irrelevant", "uncertain"]),
          reason,
        })
        .strict(),
    ),
  })
  .strict();
export type SemanticVerdict = z.infer<typeof SemanticVerdict>;

export const ProviderUsage = z.object({
  prompt_tokens: z.number().int().nonnegative(),
  completion_tokens: z.number().int().nonnegative(),
  cost: z.number().finite().nonnegative(),
  opencode: z.object({
    billing_source: z.enum(["free", "balance", "go", "go-plus", "byok"]),
  }),
});
export type ProviderUsage = z.infer<typeof ProviderUsage>;

export function validateVerdict(
  raw: SemanticVerdict,
  findings: readonly string[],
  claims: readonly string[],
) {
  const exactIds = (expected: readonly string[], observed: readonly string[]) =>
    expected.length === observed.length &&
    new Set(observed).size === observed.length &&
    expected.every((value) => observed.includes(value));
  if (
    !exactIds(
      findings,
      raw.findings.map((v) => v.id),
    ) ||
    !exactIds(
      claims,
      raw.claims.map((v) => v.id),
    )
  ) {
    throw new Error(
      "Semantic judge returned missing, duplicated or invented IDs",
    );
  }
  return raw;
}
