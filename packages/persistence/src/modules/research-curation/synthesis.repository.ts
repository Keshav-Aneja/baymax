import type { CanonicalSynthesis } from "@baymax/contracts/research-curation";
import type { PgSession } from "../../postgres/database.service.ts";
import {
  synthesisRow,
  findingRow,
  relationshipRow,
  postRankingRow,
} from "./synthesis.validators.ts";
export async function synthesis(
  db: PgSession,
  userId: string,
  runId: string,
): Promise<CanonicalSynthesis | undefined> {
  const keys = [userId, runId];
  const row = await db.row(
    "SELECT definition FROM research_syntheses WHERE user_id=$1 AND run_id=$2 ORDER BY version DESC LIMIT 1",
    keys,
  );
  if (!row) return undefined;
  return {
    ...synthesisRow.parse(row).definition,
    findings: findingRow
      .array()
      .parse(
        await db.rows(
          "SELECT definition FROM research_synthesis_findings WHERE user_id=$1 AND run_id=$2 ORDER BY id",
          keys,
        ),
      )
      .map((row) => row.definition),
    relationships: relationshipRow
      .array()
      .parse(
        await db.rows(
          "SELECT definition FROM research_knowledge_relationships WHERE user_id=$1 AND run_id=$2 ORDER BY id",
          keys,
        ),
      )
      .map((row) => row.definition),
    postRanking: postRankingRow.parse(
      await db.row(
        "SELECT definition FROM research_post_rankings WHERE user_id=$1 AND run_id=$2",
        keys,
      ),
    ).definition,
  };
}
export async function saveSynthesis(
  db: PgSession,
  synthesis: CanonicalSynthesis,
) {
  const { findings, relationships, postRanking, ...metadata } = synthesis;
  const keys = [synthesis.userId, synthesis.runId];
  await db.execute(
    "INSERT INTO research_syntheses(user_id,run_id,version,definition) VALUES($1,$2,$3,$4)",
    [...keys, synthesis.version, JSON.stringify(metadata)],
  );
  await db.execute(
    "INSERT INTO research_post_rankings(user_id,run_id,definition) VALUES($1,$2,$3)",
    [...keys, JSON.stringify(postRanking)],
  );
  for (const finding of findings) {
    await db.execute(
      "INSERT INTO research_synthesis_findings(user_id,run_id,id,definition) VALUES($1,$2,$3,$4)",
      [...keys, finding.id, JSON.stringify(finding)],
    );
    for (const claimId of finding.claimIds)
      await db.execute(
        "INSERT INTO research_finding_claims(user_id,run_id,finding_id,claim_id) VALUES($1,$2,$3,$4)",
        [...keys, finding.id, claimId],
      );
  }
  for (const relationship of relationships)
    await db.execute(
      "INSERT INTO research_knowledge_relationships(user_id,run_id,id,definition) VALUES($1,$2,$3,$4)",
      [...keys, relationship.id, JSON.stringify(relationship)],
    );
}
export async function claimSynthesisModel(
  db: PgSession,
  userId: string,
  runId: string,
) {
  return (
    (await db.execute(
      "INSERT INTO research_synthesis_model_attempts(user_id,run_id) VALUES($1,$2) ON CONFLICT DO NOTHING",
      [userId, runId],
    )) === 1
  );
}
