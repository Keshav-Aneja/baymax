import type { KnowledgePackage } from "@baymax/contracts/research-curation";
import type { PgSession } from "../../postgres/database.service.ts";
import { packageRow } from "./curation.validators.ts";
export async function knowledgePackage(
  db: PgSession,
  userId: string,
  runId: string,
) {
  const row = await db.row(
    "SELECT p.definition FROM research_knowledge_packages p JOIN research_package_runs r ON r.user_id=p.user_id AND r.package_id=p.id AND r.package_version=p.version WHERE r.user_id=$1 AND r.run_id=$2",
    [userId, runId],
  );
  return row ? packageRow.parse(row).definition : undefined;
}
export async function saveKnowledgePackage(
  db: PgSession,
  value: KnowledgePackage,
) {
  await db.execute(
    "INSERT INTO research_knowledge_packages(user_id,id,version,definition) VALUES($1,$2,$3,$4)",
    [value.userId, value.id, value.version, JSON.stringify(value)],
  );
  for (const runId of value.researchRunIds)
    await db.execute(
      "INSERT INTO research_package_runs(user_id,run_id,package_id,package_version) VALUES($1,$2,$3,$4)",
      [value.userId, runId, value.id, value.version],
    );
  for (const p of value.sequence.flatMap((item) => item.passages))
    await db.execute(
      "INSERT INTO research_package_documents(user_id,package_id,package_version,document_id,document_version) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING",
      [value.userId, value.id, value.version, p.documentId, p.documentVersion],
    );
}
