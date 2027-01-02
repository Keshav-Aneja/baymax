import {
  ScholarlyObservation,
  PublicationWarning,
  type PaperIdentity,
  type ScholarlyStatus,
} from "@baymax/contracts/knowledge-opportunities";
import type { PgSession } from "../../postgres/database.service.ts";
import { OpportunityError } from "@baymax/knowledge-opportunity-engine/errors";
import { z } from "zod";
function keys(identity: PaperIdentity) {
  return [
    identity.doi ? "doi:" + identity.doi : undefined,
    identity.openAlexId ? "openalex:" + identity.openAlexId : undefined,
  ].filter((v): v is string => v !== undefined);
}
async function saveWarnings(
  db: PgSession,
  identity: PaperIdentity,
  findings: ScholarlyStatus["findings"],
  at: string,
) {
  for (const key of keys(identity))
    for (const finding of findings) {
      await db.execute(
        "INSERT INTO scholarly_publication_warnings(identity,kind,source,notice_doi,observed_at) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING",
        [key, finding.kind, finding.source, finding.noticeDoi ?? "", at],
      );
    }
}
export async function saveObservation(
  db: PgSession,
  userId: string,
  observation: ScholarlyObservation,
) {
  const { result, observedAt, executionId } = observation;
  await db.execute(
    "INSERT INTO scholarly_observations(user_id,execution_id,observed_at,definition) VALUES($1,$2,$3,$4)",
    [userId, executionId, observedAt, JSON.stringify(observation)],
  );
  if (result.kind === "papers")
    for (const paper of result.papers) {
      const { doi, openAlexId } = paper.identity;
      if (doi && openAlexId) {
        const existing = await db.row(
          "SELECT doi FROM scholarly_work_aliases WHERE user_id=$1 AND openalex_id=$2",
          [userId, openAlexId],
        );
        if (
          existing &&
          z.object({ doi: z.string() }).parse(existing).doi !== doi
        )
          throw new OpportunityError({
            kind: "Conflict",
            message: "Conflicting scholarly identity",
          });
        await db.execute(
          "INSERT INTO scholarly_work_aliases(user_id,openalex_id,doi) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
          [userId, openAlexId, doi],
        );
        await db.execute(
          "INSERT INTO scholarly_publication_warnings(identity,kind,source,notice_doi,observed_at) SELECT $1,kind,source,notice_doi,observed_at FROM scholarly_publication_warnings WHERE identity=$2 ON CONFLICT DO NOTHING",
          ["doi:" + doi, "openalex:" + openAlexId],
        );
      }
      await saveWarnings(db, paper.identity, paper.warnings, observedAt);
    }
  if (result.kind === "status")
    await saveWarnings(
      db,
      result.record.identity,
      result.record.findings,
      observedAt,
    );
  if (result.kind === "citations")
    for (const edge of result.edges)
      await db.execute(
        "INSERT INTO scholarly_citation_edges(user_id,citing,cited,execution_id) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING",
        [userId, edge.citing, edge.cited, executionId],
      );
}
export async function observations(
  db: PgSession,
  userId: string,
  limit: number,
) {
  return z
    .array(z.object({ definition: ScholarlyObservation }))
    .parse(
      await db.rows(
        "SELECT definition FROM scholarly_observations WHERE user_id=$1 ORDER BY observed_at DESC,execution_id LIMIT $2",
        [userId, limit],
      ),
    )
    .map((row) => row.definition);
}
export async function warnings(db: PgSession, identity: PaperIdentity) {
  return z
    .array(z.object({ kind: PublicationWarning }))
    .parse(
      await db.rows(
        "SELECT DISTINCT kind FROM scholarly_publication_warnings WHERE identity IN (SELECT jsonb_array_elements_text($1::jsonb)) OR identity IN (SELECT 'doi:'||doi FROM scholarly_work_aliases WHERE openalex_id=$2) OR identity IN (SELECT 'openalex:'||openalex_id FROM scholarly_work_aliases WHERE doi=$3)",
        [
          JSON.stringify(keys(identity)),
          identity.openAlexId ?? null,
          identity.doi ?? null,
        ],
      ),
    )
    .map((row) => row.kind);
}
