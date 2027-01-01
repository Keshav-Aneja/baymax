import type { EvidenceBundle } from "@baymax/contracts/research-curation";
import type { PgSession } from "../../postgres/database.service.ts";
import {
  evidenceBundleRow,
  passageRow,
  claimRow,
  referenceRow,
  assessmentRow,
  atomRow,
} from "./evidence.validators.ts";

export async function evidenceBundle(
  db: PgSession,
  userId: string,
  runId: string,
): Promise<EvidenceBundle | undefined> {
  const record = await db.row(
    "SELECT definition FROM research_evidence_bundles WHERE user_id=$1 AND run_id=$2 ORDER BY version DESC LIMIT 1",
    [userId, runId],
  );
  if (!record) return undefined;
  const params = [userId, runId];
  const passages = passageRow
    .array()
    .parse(
      await db.rows(
        "SELECT definition FROM research_passages WHERE user_id=$1 AND run_id=$2 ORDER BY id",
        params,
      ),
    )
    .map((row) => row.definition);
  const claims = claimRow
    .array()
    .parse(
      await db.rows(
        "SELECT definition FROM research_claims WHERE user_id=$1 AND run_id=$2 ORDER BY id",
        params,
      ),
    )
    .map((row) => row.definition);
  const references = referenceRow
    .array()
    .parse(
      await db.rows(
        "SELECT definition FROM research_evidence_references WHERE user_id=$1 AND run_id=$2 ORDER BY id",
        params,
      ),
    )
    .map((row) => row.definition);
  const assessments = assessmentRow
    .array()
    .parse(
      await db.rows(
        "SELECT definition FROM research_claim_assessments WHERE user_id=$1 AND run_id=$2 ORDER BY id",
        params,
      ),
    )
    .map((row) => row.definition);
  const atoms = atomRow
    .array()
    .parse(
      await db.rows(
        "SELECT definition FROM research_knowledge_atoms WHERE user_id=$1 AND run_id=$2 ORDER BY id,version",
        params,
      ),
    )
    .map((row) => row.definition);
  return {
    ...evidenceBundleRow.parse(record).definition,
    passages,
    claims,
    references,
    assessments,
    atoms,
  };
}
export async function saveEvidenceBundle(
  db: PgSession,
  bundle: EvidenceBundle,
) {
  const { passages, claims, references, assessments, atoms, ...metadata } =
    bundle;
  const scope = [bundle.userId, bundle.runId];
  await db.execute(
    "INSERT INTO research_evidence_bundles(user_id,run_id,version,definition) VALUES($1,$2,$3,$4)",
    [...scope, bundle.version, JSON.stringify(metadata)],
  );
  for (const item of passages)
    await db.execute(
      "INSERT INTO research_passages(user_id,run_id,id,document_id,document_version,definition) VALUES($1,$2,$3,$4,$5,$6)",
      [
        ...scope,
        item.id,
        item.documentId,
        item.documentVersion,
        JSON.stringify(item),
      ],
    );
  for (const item of claims)
    await db.execute(
      "INSERT INTO research_claims(user_id,run_id,id,definition) VALUES($1,$2,$3,$4)",
      [...scope, item.id, JSON.stringify(item)],
    );
  for (const item of references)
    await db.execute(
      "INSERT INTO research_evidence_references(user_id,run_id,id,claim_id,passage_id,definition) VALUES($1,$2,$3,$4,$5,$6)",
      [...scope, item.id, item.claimId, item.passageId, JSON.stringify(item)],
    );
  for (const item of assessments)
    await db.execute(
      "INSERT INTO research_claim_assessments(user_id,run_id,id,claim_id,definition) VALUES($1,$2,$3,$4,$5)",
      [...scope, item.id, item.claimId, JSON.stringify(item)],
    );
  for (const item of atoms)
    await db.execute(
      "INSERT INTO research_knowledge_atoms(user_id,run_id,id,version,definition) VALUES($1,$2,$3,$4,$5)",
      [...scope, item.id, item.version, JSON.stringify(item)],
    );
  for (const atom of atoms) {
    for (const claimId of atom.claimIds)
      await db.execute(
        "INSERT INTO research_atom_claims(user_id,run_id,atom_id,atom_version,claim_id) VALUES($1,$2,$3,$4,$5)",
        [...scope, atom.id, atom.version, claimId],
      );
    for (const referenceId of atom.evidenceReferenceIds)
      await db.execute(
        "INSERT INTO research_atom_evidence(user_id,run_id,atom_id,atom_version,reference_id) VALUES($1,$2,$3,$4,$5)",
        [...scope, atom.id, atom.version, referenceId],
      );
  }
}
