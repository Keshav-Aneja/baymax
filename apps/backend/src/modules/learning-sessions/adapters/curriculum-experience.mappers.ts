import { createHash } from "node:crypto";
import type {
  CurriculumRevision,
  CurriculumStudyDay,
} from "@baymax/contracts/knowledge-opportunities/curriculum";
import type { ObjectivePlan } from "@baymax/contracts/knowledge-opportunities";
import {
  SessionResearchRequest,
  type SessionResearchPacket,
  type SessionCriterion,
} from "@baymax/contracts/knowledge-opportunities/session-research";
import { LessonAuthoringInput } from "@baymax/contracts/learning-sessions/lesson-draft";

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
) {
  const topics = day.concepts.join(" ").slice(0, 240);
  const criteria: SessionCriterion[] = [
    {
      id: versionKey("foundation", [objective.planVersion]),
      question: `Explain ${topics} clearly with concepts and mechanisms`,
      resourceNeed: "foundations",
      ...(proposeExternal
        ? {
            publicQuery: `${topics} explained technical guide`,
            providers: ["brave", "exa", "searxng", "purili", "context7"],
          }
        : { providers: [] }),
      maxCalls: 2,
      authorizedDocuments: [],
    },
    {
      id: versionKey("implementation", [objective.planVersion]),
      question: `${topics} practical implementation and measurement example`,
      resourceNeed: "documentation",
      ...(proposeExternal
        ? {
            publicQuery: `${topics} official documentation example`,
            providers: ["context7", "brave", "exa", "searxng", "purili"],
          }
        : { providers: [] }),
      maxCalls: 2,
      authorizedDocuments: [],
    },
    {
      id: versionKey("repository", [objective.planVersion]),
      question: `${topics} runnable implementation and correctness`,
      resourceNeed: "repository",
      ...(proposeExternal
        ? {
            publicQuery: `${topics} implementation example`,
            providers: ["github", "brave", "exa", "searxng", "purili"],
          }
        : { providers: [] }),
      maxCalls: 2,
      authorizedDocuments: [],
    },
    ...(proposeExternal
      ? [
          {
            id: versionKey("practitioner", [objective.planVersion]),
            question: `Practitioner discussion of ${topics}`,
            resourceNeed: "x-discussion",
            publicQuery: `site:x.com ${topics}`,
            providers: ["purili", "brave", "exa", "searxng"],
            maxCalls: 1,
            authorizedDocuments: [],
          } satisfies SessionCriterion,
        ]
      : []),
  ];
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
    for (const resource of criterion.resources) {
      if (resource.kind !== "candidate") continue;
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
  for (let i = 0; i < 3; i++)
    for (const group of groups) {
      const entry = group[i];
      if (entry && selected.length < 24) selected.push(entry);
    }
  return selected;
}
export function authoringInput(
  revision: CurriculumRevision,
  day: CurriculumStudyDay,
  objective: ObjectivePlan,
  evidence: LessonEvidence[],
) {
  return LessonAuthoringInput.parse({
    goal: revision.draft.request.goal,
    learnerContext: revision.draft.assumptions.slice(0, 5).join("; "),
    session: {
      curriculumId: revision.curriculumId,
      curriculumRevision: String(revision.revision),
      objectiveId: objective.objectiveId,
      objectiveRevision: objective.planVersion,
      title: day.concepts.join(" / ").slice(0, 200),
      ordinal: day.ordinal,
      minutes: objective.minutes,
      criteria: objective.facets
        .filter((f) => objective.sessionFacetIds.includes(f.id))
        .flatMap((f) =>
          f.criteria.map((c) => ({ id: c.id, description: c.requirement })),
        ),
      preparation: day.activities
        .filter((a) => a.kind === "review")
        .map((a) => a.title),
    },
    evidence,
  });
}
