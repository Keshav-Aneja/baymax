export const curriculumProgressionSchema = `
CREATE TABLE curriculum_progression_decisions(
  user_id TEXT NOT NULL,
  decision_id TEXT NOT NULL,
  curriculum_id TEXT NOT NULL,
  curriculum_revision INTEGER NOT NULL CHECK(curriculum_revision > 0),
  definition JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY(user_id,decision_id)
);
CREATE INDEX curriculum_progression_revision_lookup
  ON curriculum_progression_decisions(user_id,curriculum_id,curriculum_revision);
CREATE TABLE curriculum_reviewed_attempts(
  user_id TEXT NOT NULL,
  evidence_id TEXT NOT NULL,
  curriculum_id TEXT NOT NULL,
  curriculum_revision INTEGER NOT NULL CHECK(curriculum_revision > 0),
  lesson_revision TEXT NOT NULL,
  definition JSONB NOT NULL,
  attempted_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY(user_id,evidence_id)
);
CREATE INDEX curriculum_reviewed_attempt_history
  ON curriculum_reviewed_attempts(user_id,curriculum_id,attempted_at,evidence_id);
`;

export const freeResponseSchema = `
CREATE TABLE curriculum_free_response_attempts(
  user_id TEXT NOT NULL,
  attempt_id TEXT NOT NULL,
  curriculum_id TEXT NOT NULL,
  lesson_revision TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('submitted','grading','advice-blocked','advice-ready','reviewed')),
  definition JSONB NOT NULL,
  submitted_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY(user_id,attempt_id)
);
CREATE INDEX curriculum_free_response_history
  ON curriculum_free_response_attempts(user_id,curriculum_id,submitted_at,attempt_id);
`;

/** Separate migration so a previously initialized attempt/decision schema never
 * silently misses the append-only next-session choice table. */
export const curriculumProgressionSelectionSchema = `
CREATE TABLE curriculum_next_session_choices(
  user_id TEXT NOT NULL,
  curriculum_id TEXT NOT NULL,
  curriculum_revision INTEGER NOT NULL CHECK(curriculum_revision > 0),
  selection_version INTEGER NOT NULL CHECK(selection_version > 0),
  decision_id TEXT NOT NULL,
  definition JSONB NOT NULL,
  PRIMARY KEY(user_id,decision_id),
  UNIQUE(user_id,curriculum_id,curriculum_revision,selection_version),
  FOREIGN KEY(user_id,decision_id) REFERENCES curriculum_progression_decisions(user_id,decision_id),
  FOREIGN KEY(user_id,curriculum_id,curriculum_revision) REFERENCES learning_curriculum_revisions(user_id,curriculum_id,revision)
);
`;
