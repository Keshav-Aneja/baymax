import { z } from "zod";

export const choiceAnswer = z.object({
  type: z.literal("choice"),
  choice: z.string(),
  probabilities: z.record(z.string(), z.number().min(0).max(1)),
  confidence: z.number().min(0).max(1),
});
export const DecisionResponse = z.object({
  model: z.string(),
  answers: z.record(z.string(), choiceAnswer),
  usage: z.object({
    input_tokens: z.number().int().nonnegative(),
    output_tokens: z.number().int().nonnegative(),
    cost: z.number().finite().nonnegative(),
    opencode: z.object({
      billing_source: z.enum(["free", "balance", "go", "go-plus", "byok"]),
      allowance: z.number().finite().nonnegative().optional(),
    }),
  }),
});
export type DecisionResponse = z.infer<typeof DecisionResponse>;

const meter = z.object({
  status: z.enum(["ok", "rate-limited"]),
  percent: z.number().min(0).max(100),
});
export const GoUsage = z.object({
  usage: z.object({ rolling: meter, weekly: meter, monthly: meter }),
});

export function validateAnswers(
  raw: DecisionResponse,
  questions: Readonly<Record<string, { criteria: Record<string, string> }>>,
) {
  const expected = Object.keys(questions);
  if (
    Object.keys(raw.answers).length !== expected.length ||
    expected.some((id) => !raw.answers[id])
  )
    throw new Error("Semantic judge returned missing or invented question IDs");
  for (const id of expected) {
    const question = questions[id],
      answer = raw.answers[id];
    if (!question || !answer) throw new Error("Missing decision");
    const options = Object.keys(question.criteria);
    const probabilities = answer.probabilities;
    if (
      !(answer.choice in question.criteria) ||
      Object.keys(probabilities).length !== options.length ||
      options.some((option) => probabilities[option] === undefined) ||
      Math.abs(Object.values(probabilities).reduce((a, b) => a + b, 0) - 1) >
        0.05 ||
      (probabilities[answer.choice] ?? 0) + 0.01 <
        Math.max(...Object.values(probabilities))
    )
      throw new Error("Invalid decision options or probabilities");
  }
  return raw;
}
