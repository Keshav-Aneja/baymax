import type {
  LessonDraftContent,
  LessonFinding,
  LessonBlock,
} from "@baymax/contracts/learning-sessions/lesson-draft";
import { matrixReferenceArtifact } from "./matrix.policy.ts";

/** Concrete finding locations are an authorization boundary for a repair. */
export type LessonRepairScope =
  | { readonly kind: "full" }
  | {
      readonly kind: "sections";
      readonly blockIds: readonly string[];
      readonly check: boolean;
      readonly requiredBlockIds: readonly string[];
      readonly requiredCheck: boolean;
    };

export function lessonRepairScope(
  previous: LessonDraftContent | null,
  findings: readonly LessonFinding[],
): LessonRepairScope {
  if (
    !previous ||
    !findings.length ||
    findings.some((f) => f.blockId === null && f.kind !== "check-validity")
  )
    return { kind: "full" };
  const ids = new Set<string>();
  const required = new Set<string>();
  let check = false;
  let requiredCheck = false;
  for (const finding of findings) {
    const targetsCheck =
      finding.blockId === "check" || finding.kind === "check-validity";
    if (targetsCheck) check = true;
    if (
      finding.severity !== "minor" &&
      (finding.blockId === "check" ||
        (finding.blockId === null && finding.kind === "check-validity"))
    )
      requiredCheck = true;
    if (finding.blockId && finding.blockId !== "check") {
      ids.add(finding.blockId);
      if (finding.severity !== "minor") required.add(finding.blockId);
    }
  }
  return {
    kind: "sections",
    blockIds: [...ids],
    check,
    requiredBlockIds: [...required],
    requiredCheck,
  };
}
const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

/**
 * Model returns a complete candidate for validation/review, but can only
 * replace explicitly authorized sections. Untargeted content stays byte-
 * equivalent. No silent expansion of scope after a malformed repair.
 */
export function mergeLessonRepair(
  previous: LessonDraftContent | null,
  candidate: LessonDraftContent,
  scope: LessonRepairScope,
): { content: LessonDraftContent } | { error: string } {
  if (scope.kind === "full") return { content: candidate };
  if (!previous)
    return { error: "Scoped repair requires an exact prior draft." };
  const targets = new Set(scope.blockIds);
  const oldIds = previous.blocks.map((block) => block.id);
  const candidateIds = candidate.blocks.map((block) => block.id);
  if (
    new Set(candidateIds).size !== candidateIds.length ||
    candidateIds.length !== oldIds.length ||
    oldIds.some((id) => !candidateIds.includes(id)) ||
    [...targets].some((id) => !oldIds.includes(id))
  )
    return {
      error: "Scoped repair must retain the exact prior block identities.",
    };
  const blocks: LessonBlock[] = [];
  for (const old of previous.blocks) {
    if (!targets.has(old.id)) {
      blocks.push(old);
      continue;
    }
    const replacement = candidate.blocks.find((block) => block.id === old.id);
    if (
      !replacement ||
      replacement.kind !== old.kind ||
      replacement.minutes !== old.minutes ||
      !same(replacement.criterionIds, old.criterionIds)
    )
      return {
        error:
          "Scoped repair cannot change block kind, time or bound criteria.",
      };
    blocks.push(replacement);
  }
  if (
    scope.check &&
    (candidate.check.minutes !== previous.check.minutes ||
      !same(candidate.check.criterionIds, previous.check.criterionIds))
  )
    return {
      error: "Scoped repair cannot change assessment time or bound criteria.",
    };

  // A targeted lab may be rebound to the exact merged prior worked example.
  // Untargeted labs are preserved; stale dependent references fail closed.
  const completed = blocks.map((block) => {
    if (block.kind !== "lab" || !targets.has(block.id)) return block;
    const rest = { ...block };
    delete rest.referenceMatrices;
    const referenceMatrices = matrixReferenceArtifact(blocks, block);
    return { ...rest, ...(referenceMatrices ? { referenceMatrices } : {}) };
  });
  if (scope.requiredCheck && same(candidate.check, previous.check))
    return {
      error:
        "Required assessment repair was unchanged; the targeted major/blocker remains unresolved.",
    };
  for (const id of scope.requiredBlockIds) {
    if (
      same(
        completed.find((b) => b.id === id),
        previous.blocks.find((b) => b.id === id),
      )
    )
      return {
        error: `Required block repair was unchanged (${id}); the targeted major/blocker remains unresolved.`,
      };
  }
  const workedExampleChanged = completed.some(
    (block) =>
      block.kind === "worked-example" &&
      targets.has(block.id) &&
      !same(
        block,
        previous.blocks.find((prior) => prior.id === block.id),
      ),
  );
  for (const lab of completed) {
    if (!workedExampleChanged || lab.kind !== "lab" || targets.has(lab.id))
      continue;
    const expected = matrixReferenceArtifact(completed, lab);
    if (!same(lab.referenceMatrices, expected))
      return {
        error:
          "Changed worked example has an untargeted dependent lab reference; explicitly review the lab too.",
      };
  }
  return {
    content: {
      promise: previous.promise,
      blocks: completed,
      check: scope.check ? candidate.check : previous.check,
    },
  };
}
