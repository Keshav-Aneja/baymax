import { z } from "zod";
import { DocumentType } from "@baymax/contracts/knowledge-opportunities";
import { ResearchBudget } from "@baymax/contracts/research-curation";

const key = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const SourceFixture = z
  .object({
    id: key,
    title: z.string().min(1).max(500),
    text: z.string().min(10).max(8000),
    type: DocumentType,
    owner: z.enum(["learner", "other"]),
    relevance: z.enum(["essential", "related", "distractor", "forbidden"]),
    lineage: key,
  })
  .strict();
export type SourceFixture = z.infer<typeof SourceFixture>;
export const ExpectedFinding = z
  .object({
    id: key,
    statement: z.string().min(10).max(1200),
    sourceIds: key.array(),
    disposition: z.enum(["teach", "disputed", "missing", "quarantine"]),
  })
  .strict();
export type ExpectedFinding = z.infer<typeof ExpectedFinding>;
export const BenchmarkCase = z
  .object({
    id: key,
    category: z.enum([
      "engineering",
      "academic",
      "foundational",
      "emerging",
      "verification",
      "cross-domain",
    ]),
    topic: z.string().min(1).max(160),
    objective: z.string().min(1).max(500),
    priorKnowledge: z.string().min(1),
    sources: SourceFixture.array(),
    findings: ExpectedFinding.array().min(1),
    referenceLeads: z.string().url().array(),
    budget: ResearchBudget,
    maxMinutes: z.number().int().positive().max(180),
  })
  .strict()
  .superRefine((value, ctx) => {
    const sourceIds = new Set(value.sources.map((s) => s.id));
    const findings = new Set(value.findings.map((f) => f.id));
    if (
      sourceIds.size !== value.sources.length ||
      findings.size !== value.findings.length
    )
      ctx.addIssue({ code: "custom", message: "Fixture IDs must be unique" });
    for (const finding of value.findings) {
      if (
        (finding.disposition !== "missing" && !finding.sourceIds.length) ||
        finding.sourceIds.some((id) => !sourceIds.has(id))
      )
        ctx.addIssue({
          code: "custom",
          message: "Finding refers to unknown fixture",
        });
    }
    if (value.budget.maxTokens || value.budget.maxCostMicros)
      ctx.addIssue({
        code: "custom",
        message: "Phase 0 fixture budget must be model-free",
      });
  });
export type BenchmarkCase = z.infer<typeof BenchmarkCase>;

export function fixtureUrl(caseId: string, sourceId: string) {
  return `https://baymax-benchmark.invalid/${caseId}/${sourceId}`;
}
