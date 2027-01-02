import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import {
  CurriculumDayBinding,
  CurriculumRevision,
} from "@baymax/contracts/knowledge-opportunities/curriculum";
import { ProgressionInput } from "@baymax/contracts/learning-sessions/progression";
import { recommendCurriculumProgression } from "@baymax/learning-session-engine/progression";
import {
  PostgresCurriculumProgressionRepository,
  curriculumProgressionSchema,
  curriculumProgressionSelectionSchema,
} from "@baymax/persistence/learning-progression";
import {
  PostgresFreeResponseRepository,
  freeResponseSchema,
} from "@baymax/persistence/learning-free-response";
import {
  PostgresDatabase,
  migratePostgres,
} from "@baymax/persistence/postgres";
import {
  scopedDayOutcome,
  dayOutcomeId,
} from "../../../apps/backend/src/modules/learning-sessions/adapters/curriculum-progression.mappers.ts";
import { createTestDatabase } from "../../support/persistence/database.lifecycle.ts";

const path = process.env.BAYMAX_REAL_CURRICULUM_PATH;
const enabled = Boolean(path && process.env.BAYMAX_TEST_DATABASE_URL);
const RealCurriculumOutput = z.object({
  revision: CurriculumRevision,
  bindings: CurriculumDayBinding.array(),
});
test(
  "actual generated curriculum remains pending without reviewed material or actual learner evidence",
  { skip: !enabled },
  async () => {
    assert.ok(path);
    // This input must be the actual saved result of the configured model and
    // curriculum confirmation/bind-day calls. Do not use a manufactured plan.
    const raw: unknown = JSON.parse(await readFile(path, "utf8"));
    const { revision, bindings } = RealCurriculumOutput.parse(raw);
    const days = [...revision.draft.studyDays].sort(
      (a, b) => a.ordinal - b.ordinal,
    );
    const outcomes = days.map((day, index) =>
      scopedDayOutcome(
        day,
        bindings.find((binding) => binding.ordinal === day.ordinal),
        "intermediate",
        days[index - 1]?.ordinal,
        revision,
      ),
    );
    const owner = "curriculum-eval-learner";
    const fixture = await createTestDatabase();
    const db = new PostgresDatabase(fixture.url);
    try {
      await migratePostgres(db);
      // This optional live-data probe also works on the independent work-order
      // branch before the root registers the additive migrations.
      for (const [name, schema] of [
        ["curriculum_progression_decisions", curriculumProgressionSchema],
        ["curriculum_free_response_attempts", freeResponseSchema],
        [
          "curriculum_next_session_choices",
          curriculumProgressionSelectionSchema,
        ],
      ] as const) {
        const row = await db.session.row("SELECT to_regclass($1) AS name", [
          name,
        ]);
        if (!row?.name) await db.session.execute(schema);
      }
      const store = new PostgresCurriculumProgressionRepository(db);
      const attempts = await store.attempts(owner, revision.curriculumId);
      assert.deepEqual(attempts, []);
      const input = ProgressionInput.parse({
        snapshot: {
          ownerId: owner,
          curriculumId: revision.curriculumId,
          curriculumRevision: revision.revision,
          currentOutcomeId: dayOutcomeId(revision.binding.ordinal),
          selectionVersion: 0,
          remainingMinutes: revision.draft.request.minutesPerDay,
          outcomes,
          eligibleActivities: [],
        },
        attempts,
        acceptedCarry: [],
        now: new Date().toISOString(),
      });
      const first = recommendCurriculumProgression(input);
      assert.equal(first.route, "pending");
      assert.equal(first.evidenceIds.length, 0);
      const units = days.flatMap((day) => day.learningUnits ?? []);
      if (units.length) {
        assert.equal(first.unitProgress?.length, units.length);
        assert.ok(
          first.unitProgress?.every((unit) => unit.status === "not-reviewed"),
        );
        assert.deepEqual(
          first.unitProgress?.map((unit) => unit.unitId),
          units.map((unit) => unit.id),
        );
      }
      const saved = await store.saveDecision(first);
      const retry = await store.saveDecision(
        recommendCurriculumProgression({
          ...input,
          now: new Date().toISOString(),
        }),
      );
      assert.deepEqual(retry, saved);
      assert.deepEqual(await store.decision(owner, saved.decisionId), saved);
      assert.equal(
        await store.decision("unrelated-eval-owner", saved.decisionId),
        undefined,
      );
      assert.equal(
        await store.selection(owner, revision.curriculumId, revision.revision),
        undefined,
      );
      assert.equal(
        await store.selectionForDecision(owner, saved.decisionId),
        undefined,
      );
      const freeResponses = new PostgresFreeResponseRepository(db);
      assert.equal(
        await freeResponses.read(owner, saved.decisionId),
        undefined,
      );
      // No human/exercise evidence or model advice was created by this probe.
      console.log(
        "Actual curriculum study days:",
        days.length,
        "route:",
        first.route,
        "reviewed attempts:",
        attempts.length,
      );
    } finally {
      await db.close();
      await fixture.close();
    }
  },
);
