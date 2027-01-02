import { createHash } from "node:crypto";
import type {
  CurriculumRevision,
  CurriculumStudyDay,
  CurriculumLearningUnit,
} from "@baymax/contracts/knowledge-opportunities/curriculum";
import type {
  ObjectivePlan,
  Criterion,
} from "@baymax/contracts/knowledge-opportunities";
import { curriculumResearchRoute } from "./curriculum-research.policy.ts";
import {
  SessionResearchRequest,
  type SessionResearchPacket,
  type SessionCriterion,
} from "@baymax/contracts/knowledge-opportunities/session-research";
import {
  LessonAuthoringInput,
  LessonSessionBinding,
} from "@baymax/contracts/learning-sessions/lesson-draft";

type LessonEvidence = LessonAuthoringInput["evidence"][number];

export const versionKey = (prefix: string, parts: unknown): string =>
  prefix +
  "-" +
  createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 40);

/** Only curriculum-derived technical terms are proposed as public queries.
 * The owner sees exact plans and approves them before dispatch; no private
 * profile or source excerpt enters a query by default. */
export function sessionResearchRequest(
  revision: CurriculumRevision,
  day: CurriculumStudyDay,
  objective: ObjectivePlan,
  proposeExternal: boolean,
  unit?: CurriculumLearningUnit,
) {
  const kinds = [
    "foundations",
    "documentation",
    "repository",
    ...(proposeExternal ? ["x-discussion" as const] : []),
  ] as const;
  const providerSets: Record<
    "foundations" | "documentation" | "repository" | "x-discussion",
    SessionCriterion["providers"]
  > = {
    foundations: ["brave", "exa", "searxng", "purili", "context7"],
    documentation: ["context7", "brave", "exa", "searxng", "purili"],
    repository: ["github", "brave", "exa", "searxng", "purili"],
    "x-discussion": ["purili", "brave", "exa", "searxng"],
  };
  const criteria: SessionCriterion[] = kinds.map((kind) => {
    const route = curriculumResearchRoute(revision, day, objective, kind, unit);
    const enabled = proposeExternal && route.publicQuery !== undefined;
    return {
      id: versionKey(kind, [objective.planVersion, ...(unit ? [unit.id] : [])]),
      question: route.question,
      resourceNeed: kind,
      ...(route.searchFocus ? { searchFocus: route.searchFocus } : {}),
      ...(enabled
        ? { publicQuery: route.publicQuery, providers: providerSets[kind] }
        : { providers: [] }),
      maxCalls: kind === "x-discussion" ? 1 : 2,
      authorizedDocuments: [],
    };
  });
  return SessionResearchRequest.parse({
    curriculumId: revision.curriculumId,
    curriculumRevision: revision.revision,
    objectiveId: objective.objectiveId,
    objectiveRevision: objective.planVersion,
    learnerLevel:
      objective.learnerDepth === "introductory"
        ? "beginner"
        : objective.learnerDepth === "technical"
          ? "advanced"
          : objective.learnerDepth,
    criteria,
    maxMinutes: 10,
  });
}

const sourceKind = (type: string, url: string): LessonEvidence["kind"] =>
  type === "research_paper"
    ? "paper"
    : type === "documentation"
      ? "official-docs"
      : new URL(url).hostname === "github.com"
        ? "repository"
        : type === "article"
          ? "engineering-blog"
          : "other";

/** Course author sees only resolved, deduplicated authorized source spans. */
export function packetEvidence(
  packet: SessionResearchPacket,
): LessonEvidence[] {
  const evidence = new Map<string, LessonEvidence>();
  for (const criterion of packet.criteria) {
    const candidates = criterion.resources.filter(
      (resource) => resource.kind === "candidate",
    );
    const selectedSources = candidates.slice(0, 3);
    for (const resource of selectedSources) {
      for (const span of resource.passages) {
        const id = versionKey("evidence", [
          resource.documentId,
          resource.documentVersion,
          span.start,
          span.end,
        ]);
        if (evidence.has(id)) continue;
        evidence.set(id, {
          id,
          documentId: resource.documentId,
          contentHash: resource.contentHash,
          start: span.start,
          end: span.end,
          title: resource.title,
          url: resource.url,
          kind: sourceKind(resource.documentType, resource.url),
          excerpt: span.text,
          version: resource.documentVersion,
          locator: span.locator
            ? JSON.stringify(span.locator).slice(0, 400)
            : resource.githubLocator
              ? JSON.stringify(resource.githubLocator).slice(0, 400)
              : `description:${span.start}-${span.end}`,
        });
      }
    }
  }
  // Rotate document selection so one source cannot crowd all other resources out.
  const byDocument = new Map<string, LessonEvidence[]>();
  for (const entry of evidence.values()) {
    const items = byDocument.get(entry.documentId ?? entry.id) ?? [];
    items.push(entry);
    byDocument.set(entry.documentId ?? entry.id, items);
  }
  const groups = [...byDocument.values()];
  const selected: LessonEvidence[] = [];
  let characters = 0;
  for (let i = 0; i < 3; i++)
    for (const group of groups) {
      const entry = group[i];
      if (
        entry &&
        selected.length < 24 &&
        characters + entry.excerpt.length <= 40_000
      ) {
        selected.push(entry);
        characters += entry.excerpt.length;
      }
    }
  return selected;
}
/** Carry the full scoped objective into authoring, approval and assessment.
 * Conditions are authoritative data, not optional teaching hints. */
export function scopedCriterionDescription(criterion: Criterion): string {
  return [
    criterion.requirement,
    "Subject: " + criterion.subject,
    "Relation: " + criterion.relation,
    ...(criterion.object === undefined ? [] : ["Object: " + criterion.object]),
    ...(criterion.conditions.length
      ? [
          "Conditions:\n" +
            criterion.conditions
              .map((condition, i) => i + 1 + ". " + condition)
              .join("\n"),
        ]
      : []),
    "Required evidence: " + criterion.evidenceKind,
  ].join("\n");
}

export function unitSessionBinding(
  revision: CurriculumRevision,
  day: CurriculumStudyDay,
  objective: ObjectivePlan,
  unit: CurriculumLearningUnit,
) {
  const unitOrdinal =
    (day.learningUnits ?? []).findIndex((value) => value.id === unit.id) + 1;
  const parentCriterionIds = objective.facets
    .filter((f) => objective.sessionFacetIds.includes(f.id))
    .flatMap((f) => f.criteria.map((criterion) => criterion.id));
  return LessonSessionBinding.parse({
    curriculumId: revision.curriculumId,
    curriculumRevision: String(revision.revision),
    objectiveId: objective.objectiveId,
    objectiveRevision: objective.planVersion,
    title: unit.title,
    ordinal: day.ordinal,
    ...(revision.draft.learningEnvironment
      ? {
          environmentId: revision.draft.learningEnvironment.id,
          environmentRevision: revision.draft.learningEnvironment.revisionId,
        }
      : {}),
    unitId: unit.id,
    unitRevision: versionKey("curriculum-unit", [
      revision.curriculumId,
      revision.revision,
      objective.planVersion,
      day.ordinal,
      unit,
    ]),
    unitOrdinal,
    unitKind: unit.kind,
    parentCriterionIds,
    prerequisiteUnitIds: unit.prerequisiteUnitIds,
    minutes: unit.minutes,
    criteria: [
      {
        id: unit.criterion.id,
        description:
          unit.criterion.description +
          "\nPurpose: " +
          unit.purpose +
          "\nSuccess condition: " +
          unit.successCondition,
      },
    ],
    preparation: (day.learningUnits ?? [])
      .filter((prior) => unit.prerequisiteUnitIds.includes(prior.id))
      .map((prior) => "Prior planned unit: " + prior.title),
  });
}
export function authoringInput(
  revision: CurriculumRevision,
  day: CurriculumStudyDay,
  objective: ObjectivePlan,
  evidence: LessonEvidence[],
  unit?: CurriculumLearningUnit,
) {
  return LessonAuthoringInput.parse({
    goal: revision.draft.request.goal,
    learnerContext: revision.draft.assumptions.slice(0, 5).join("; "),
    session: unit
      ? unitSessionBinding(revision, day, objective, unit)
      : {
          curriculumId: revision.curriculumId,
          curriculumRevision: String(revision.revision),
          objectiveId: objective.objectiveId,
          objectiveRevision: objective.planVersion,
          title: day.concepts.join(" / ").slice(0, 200),
          ...(revision.draft.learningEnvironment
            ? {
                environmentId: revision.draft.learningEnvironment.id,
                environmentRevision:
                  revision.draft.learningEnvironment.revisionId,
              }
            : {}),
          ordinal: day.ordinal,
          minutes: objective.minutes,
          criteria: objective.facets
            .filter((f) => objective.sessionFacetIds.includes(f.id))
            .flatMap((f) =>
              f.criteria.map((c) => ({
                id: c.id,
                description: scopedCriterionDescription(c),
              })),
            ),
          preparation: day.activities
            .filter((a) => a.kind === "review")
            .map((a) => a.title),
        },
    ...(revision.draft.learningEnvironment
      ? {
          environment: {
            id: revision.draft.learningEnvironment.id,
            revisionId: revision.draft.learningEnvironment.revisionId,
            authority: revision.draft.learningEnvironment.authority,
            selection: {
              tool: revision.draft.learningEnvironment.selection.tool,
              runtime: revision.draft.learningEnvironment.selection.runtime,
              artifactId:
                revision.draft.learningEnvironment.selection.artifactId,
              artifactVersion:
                revision.draft.learningEnvironment.selection.artifactVersion,
              setupStatus:
                revision.draft.learningEnvironment.selection.setup.status,
            },
          },
        }
      : {}),
    evidence,
  });
}
