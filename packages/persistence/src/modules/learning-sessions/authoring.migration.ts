// Additive owner-scoped private authoring history. Existing reviewed material
// authority remains unchanged; these tables cannot activate a lesson.
export const instructionalDraftSchema = `
CREATE TABLE instructional_drafts(
 user_id TEXT NOT NULL, run_id TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL, definition JSONB NOT NULL,
 PRIMARY KEY(user_id,run_id)
);
CREATE INDEX instructional_drafts_curriculum_revision ON instructional_drafts(
 user_id, (definition->'result'->'draft'->'session'->>'curriculumId'), (definition->'result'->'draft'->>'revision')
);
CREATE TABLE instructional_owner_reviews(
 user_id TEXT NOT NULL, run_id TEXT NOT NULL, revision TEXT NOT NULL, reviewed_at TIMESTAMPTZ NOT NULL,
 material_id TEXT, material_revision TEXT, definition JSONB NOT NULL,
 PRIMARY KEY(user_id,run_id,revision),
 FOREIGN KEY(user_id,run_id) REFERENCES instructional_drafts(user_id,run_id),
 FOREIGN KEY(user_id,material_id,material_revision) REFERENCES learning_materials(user_id,id,revision),
 CHECK ((material_id IS NULL)=(material_revision IS NULL))
);
`;
