import { z } from "zod";
import {
  LessonCritique,
  LessonDraftContent,
  LessonBlock,
  MatrixCalculation,
  type MatrixCalculation as MatrixCalculationType,
} from "@baymax/contracts/learning-sessions/lesson-draft";
import {
  computedMatrixResult,
  matrixReferenceArtifact,
} from "@baymax/learning-session-engine/authoring";

// The summary is display-only; the model verdict and every actionable finding
// remain mandatory and strictly validated. Some real providers omit or encode
// long summaries inconsistently, which must not invalidate a clear review.
export const LessonCritiqueResponse = LessonCritique.extend({
  summary: z.unknown().optional(),
}).transform((raw) => {
  const proposed =
    typeof raw.summary === "string"
      ? raw.summary
      : Array.isArray(raw.summary) &&
          raw.summary.every((item) => typeof item === "string")
        ? raw.summary.join("\n")
        : undefined;
  const summary = LessonCritique.shape.summary.safeParse(proposed);
  return {
    verdict: raw.verdict,
    findings: raw.findings,
    summary: summary.success
      ? summary.data
      : `Independent critic returned a ${raw.verdict} verdict and ${raw.findings.length} structured findings.`,
  };
});

// Some actual structured provider responses interpreted the prompt's phrase
// "optional code" as a sole optional:{code:{...}} wrapper. Normalize only
// that exact display-code wrapper, never an optional lab or arbitrary fields.
const labCodeWrapper = z
  .object({
    kind: z.literal("lab"),
    optional: z
      .object({
        code: z
          .object({
            language: z.enum([
              "python",
              "javascript",
              "typescript",
              "shell",
              "text",
            ]),
            source: z.string(),
          })
          .strict(),
      })
      .strict(),
  })
  .passthrough();

const blockEnvelope = z.object({ blocks: z.array(z.unknown()) }).passthrough();
const matrixEnvelope = z
  .object({
    kind: z.literal("worked-example"),
    matrixCalculations: z.array(z.unknown()).max(12),
  })
  .passthrough();
const matrixRow = z.object({}).passthrough();
const operandReference = z
  .object({ from: z.string().min(1).max(200) })
  .strict();
const operandKeys = ["left", "right", "matrix", "logits"] as const;
function canonicalMatrices(block: unknown) {
  const parsed = matrixEnvelope.safeParse(block);
  if (!parsed.success) return block;
  const completed = new Map<string, MatrixCalculationType>();
  return {
    ...parsed.data,
    matrixCalculations: parsed.data.matrixCalculations.map((candidate) => {
      const row = matrixRow.safeParse(candidate);
      if (!row.success) return candidate;
      // The result is intentionally ignored: only explicit typed operation
      // operands determine the server-computed values.
      const operands = { ...row.data };
      delete operands.result;
      delete operands.computedBy;
      delete operands.inputRefs;
      const resolved = { ...operands };
      const inputRefs: Partial<Record<(typeof operandKeys)[number], string>> =
        {};
      for (const name of operandKeys) {
        const ref = operandReference.safeParse(operands[name]);
        if (!ref.success) continue;
        const previous = completed.get(ref.data.from);
        if (!previous) return candidate;
        resolved[name] = previous.result;
        inputRefs[name] = ref.data.from;
      }
      const typed = MatrixCalculation.safeParse({ ...resolved, result: [[0]] });
      if (!typed.success) return candidate;
      const result = computedMatrixResult(typed.data);
      if (!result) return candidate;
      const checked = MatrixCalculation.safeParse({
        ...resolved,
        result,
        computedBy: "deterministic-matrix-v1",
        ...(Object.keys(inputRefs).length ? { inputRefs } : {}),
      });
      if (!checked.success) return candidate;
      const id = checked.data.stepId;
      if (id) {
        if (completed.has(id)) return candidate;
        completed.set(id, checked.data);
      }
      return checked.data;
    }),
  };
}

export const LessonDraftResponse = z.preprocess((raw) => {
  const envelope = blockEnvelope.safeParse(raw);
  if (!envelope.success) return raw;
  const mapped = envelope.data.blocks.map((block) => {
    const wrapped = labCodeWrapper.safeParse(block);
    if (!wrapped.success || Object.hasOwn(wrapped.data, "code"))
      return canonicalMatrices(block);
    const { optional, ...rest } = wrapped.data;
    return { ...rest, code: optional.code };
  });
  // Parse the canonical lesson before deriving immutable reference data.
  // Ignore any provider-supplied reference payload; only this code creates it.
  const blocks = mapped.map((block) => {
    const row = matrixRow.safeParse(block);
    if (!row.success || row.data.kind !== "lab") return block;
    const rest = { ...row.data };
    delete rest.referenceMatrices;
    return rest;
  });
  const typed = LessonBlock.array().safeParse(blocks);
  if (!typed.success) return { ...envelope.data, blocks };
  return {
    ...envelope.data,
    blocks: typed.data.map((block) => {
      if (block.kind !== "lab") return block;
      const referenceMatrices = matrixReferenceArtifact(typed.data, block);
      return { ...block, ...(referenceMatrices ? { referenceMatrices } : {}) };
    }),
  };
}, LessonDraftContent);
