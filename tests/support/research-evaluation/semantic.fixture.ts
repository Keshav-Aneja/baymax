import { z } from "zod";

export function mockGoUsage(percent = 10, status = "ok") {
  const meter = { percent, status };
  return Response.json({
    usage: { rolling: meter, weekly: meter, monthly: meter },
  });
}

export function mockDecisionResponse(
  body: unknown,
  selected = "uncertain",
  probability = 1,
  billingSource = "go",
  cost = 0,
) {
  const { questions } = z
    .object({
      questions: z.record(
        z.string(),
        z.object({ criteria: z.record(z.string(), z.string()) }),
      ),
    })
    .parse(body);
  return {
    model: "jev-1.16.0",
    answers: Object.fromEntries(
      Object.entries(questions).map(([id, question]) => {
        const choices = Object.keys(question.criteria);
        const choice = choices.includes(selected)
          ? selected
          : (choices[0] ?? "uncertain");
        return [
          id,
          {
            type: "choice" as const,
            choice,
            probabilities: Object.fromEntries(
              choices.map((value) => [
                value,
                value === choice
                  ? probability
                  : (1 - probability) / (choices.length - 1),
              ]),
            ),
            confidence: probability,
          },
        ];
      }),
    ),
    usage: {
      input_tokens: 100,
      output_tokens: 30,
      cost,
      opencode: { billing_source: billingSource, allowance: 0.0000042 },
    },
  };
}
