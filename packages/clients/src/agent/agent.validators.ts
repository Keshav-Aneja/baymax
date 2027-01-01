import { z } from "zod";

export const AgentProviderConfig = z.object({
  baseUrl: z.string().url(),
  model: z.string().min(1),
  apiKey: z.string().optional(),
  protocol: z.enum(["openai", "deepseek"]).optional(),
  timeoutMs: z.number().int().min(1).max(120_000).optional(),
  researchPricing: z
    .object({
      inputMicrosPerMillion: z.number().int().min(0).max(100_000_000_000),
      outputMicrosPerMillion: z.number().int().min(0).max(100_000_000_000),
    })
    .optional(),
});
export type AgentProviderConfig = z.infer<typeof AgentProviderConfig>;

const envelope = z.object({
  choices: z
    .tuple([z.object({ message: z.object({ content: z.string() }) })])
    .rest(z.object({ message: z.object({ content: z.string() }) })),
});
export function validateAgentConfig(input: unknown) {
  return AgentProviderConfig.parse(input);
}
export function validateStructuredResponse<A>(
  input: unknown,
  schema: z.ZodType<A, z.ZodTypeDef, unknown>,
): A {
  const parsed = envelope.parse(input);
  const json: unknown = JSON.parse(parsed.choices[0].message.content);
  return schema.parse(json);
}

export const validateOutputLimit = (input: unknown) =>
  z.number().int().min(1).max(100000).optional().parse(input);
