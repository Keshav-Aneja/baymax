export const lessonSchema = `
ALTER TABLE research_package_runs ADD CONSTRAINT research_package_runs_exact_mapping UNIQUE(user_id,run_id,package_id,package_version);
CREATE TABLE research_lesson_decisions(
 user_id TEXT NOT NULL,run_id TEXT NOT NULL,package_id TEXT NOT NULL,package_version INTEGER NOT NULL,
 policy_version TEXT NOT NULL,definition JSONB NOT NULL,PRIMARY KEY(user_id,run_id),
 FOREIGN KEY(user_id,run_id,package_id,package_version)
  REFERENCES research_package_runs(user_id,run_id,package_id,package_version),
 FOREIGN KEY(user_id,package_id,package_version)
  REFERENCES research_knowledge_packages(user_id,id,version)
);
`;
