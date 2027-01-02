import { z } from "zod";

export const AgentProviderConfig = z.object({
  baseUrl: z.string().url(),
  model: z.string().min(1),
  apiKey: z.string().optional(),
  userAgent: z
    .string()
    .regex(/^[A-Za-z0-9._/-]{1,128}$/)
    .optional(),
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
  schema: z.ZodType<A, unknown>,
): A {
  const parsed = envelope.parse(input);
  const json: unknown = JSON.parse(parsed.choices[0].message.content);
  return schema.parse(json);
}

export const DecisionChoice = z
  .object({
    type: z.literal("choice"),
    instructions: z.string().min(1).max(6000),
    criteria: z.record(z.string(), z.string().min(1).max(1000)),
  })
  .strict()
  .refine(
    (q) =>
      Object.keys(q.criteria).length >= 2 &&
      Object.keys(q.criteria).length <= 10,
  );
export type DecisionChoice = z.infer<typeof DecisionChoice>;
export const DecisionInput = z
  .object({
    state: z.string().min(1).max(32000),
    questions: z.record(z.string(), DecisionChoice),
  })
  .strict()
  .refine(
    (v) =>
      Object.keys(v.questions).length >= 1 &&
      Object.keys(v.questions).length <= 64,
  );

export const validateOutputLimit = (input: unknown) =>
  z.number().int().min(1).max(100000).optional().parse(input);
