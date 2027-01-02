import assert from "node:assert/strict";
import test from "node:test";
import { createRuntime } from "../../../apps/backend/src/bootstrap/runtime.ts";
import { createServer } from "../../../apps/backend/src/server.ts";
import { createTestDatabase } from "../../support/persistence/database.lifecycle.ts";
import {
  CurriculumDayBinding,
  CurriculumProposal,
  CurriculumRevision,
} from "@baymax/contracts/knowledge-opportunities/curriculum";

const enabled = process.env.BAYMAX_LIVE_CURRICULUM === "1";

void test(
  "real-model curriculum drafts and binds all first-week objectives atomically",
  { skip: !enabled, timeout: 600_000 },
  async () => {
    const key = process.env.BAYMAX_MODEL_KEY;
    assert.ok(key, "Explicit live test requires a real model key");
    const db = await createTestDatabase();
    const runtime = createRuntime(db.url, {
      baseUrl:
        process.env.BAYMAX_MODEL_URL ??
        "https://opencode.ai/inference/go/openai/v1",
      model: process.env.BAYMAX_MODEL_NAME ?? "deepseek-v4.1-flash",
      apiKey: key,
      protocol: "deepseek",
      timeoutMs: 120_000,
    });
    const userToken = "curriculum-live-owner-token-001";
    const otherToken = "curriculum-live-owner-token-002";
    const app = createServer(runtime, {
      userId: "live-curriculum-learner",
      userToken,
    });
    const other = createServer(runtime, {
      userId: "other-curriculum-learner",
      userToken: otherToken,
    });
    const headers = { authorization: "Bearer " + userToken };
    const base = "/api/v1/knowledge/curricula";
    const request = {
      goal: "I want to learn inference engineering",
      weeks: 2,
      studyDays: 6,
      minutesPerDay: 135,
      projectPreference:
        "Experienced backend engineer; no stated model-internals mastery. Prefer hands-on laptop-friendly work and prioritize foundations in this learning window.",
      modelConsent: true,
    };
    try {
      const raw = await app.inject({
        method: "POST",
        url: base + "/draft",
        headers,
        payload: request,
      });
      assert.equal(raw.statusCode, 200, raw.body);
      const result = CurriculumProposal.parse(raw.json());
      assert.equal(result.kind, "draft");
      if (result.kind !== "draft") return;
      assert.ok(
        result.draft.subjectExpert,
        "Live subject expert advisory is persisted with the curriculum",
      );
      assert.equal(result.draft.subjectExpert.authority, "advisory-only");
      assert.ok(
        result.draft.subjectExpert.concepts.some(
          (c) => c.horizon === "current-window",
        ),
      );
      assert.ok(
        result.draft.subjectExpert.researchLeads.every(
          (lead) => lead.authority === "unverified-lead",
        ),
      );
      assert.equal(result.draft.milestones.length, request.weeks);
      assert.equal(result.draft.studyDays.length, request.studyDays);
      const payload = {
        draftId: result.draft.id,
        expectedRevision: 0,
        idempotencyKey: "confirm-plan",
      };
      const replies = await Promise.all([
        app.inject({
          method: "POST",
          url: base + "/confirm",
          headers,
          payload,
        }),
        app.inject({
          method: "POST",
          url: base + "/confirm",
          headers,
          payload,
        }),
      ]);
      for (const response of replies)
        assert.equal(response.statusCode, 200, response.body);
      const revision = CurriculumRevision.parse(replies[0]?.json());
      assert.deepEqual(replies[1]?.json(), revision);
      const stale = await app.inject({
        method: "POST",
        url: base + "/confirm",
        headers,
        payload: { ...payload, idempotencyKey: "competing-confirm" },
      });
      assert.equal(stale.statusCode, 409);
      const changed = await app.inject({
        method: "POST",
        url: base + "/confirm",
        headers,
        payload: { ...payload, expectedRevision: 1 },
      });
      assert.equal(changed.statusCode, 409);
      const read = await app.inject({
        method: "GET",
        url: base + "/" + revision.curriculumId,
        headers,
      });
      assert.equal(read.statusCode, 200, read.body);
      assert.deepEqual(read.json(), revision);
      const history = await app.inject({
        method: "GET",
        url: base + "/" + revision.curriculumId + "/revisions/1",
        headers,
      });
      assert.deepEqual(history.json(), revision);
      const otherRead = await other.inject({
        method: "GET",
        url: base + "/" + revision.curriculumId,
        headers: { authorization: "Bearer " + otherToken },
      });
      assert.equal(otherRead.statusCode, 404);
      const otherConfirm = await other.inject({
        method: "POST",
        url: base + "/confirm",
        headers: { authorization: "Bearer " + otherToken },
        payload,
      });
      assert.equal(otherConfirm.statusCode, 404);
      for (const day of revision.draft.studyDays) {
        const url = base + "/" + revision.curriculumId + "/bind-day";
        const bound = await app.inject({
          method: "POST",
          url,
          headers,
          payload: { expectedRevision: 1, ordinal: day.ordinal },
        });
        assert.equal(bound.statusCode, 200, bound.body);
        const binding = CurriculumDayBinding.parse(bound.json());
        const replay = await app.inject({
          method: "POST",
          url,
          headers,
          payload: { expectedRevision: 1, ordinal: day.ordinal },
        });
        assert.deepEqual(replay.json(), binding);
        if (day.ordinal === 1) assert.deepEqual(binding, revision.binding);
        const objective = await app.inject({
          method: "POST",
          url: "/api/v1/knowledge/learning/objective",
          headers,
          payload: {
            planId: binding.learningPlanId,
            intentId: binding.intentId,
          },
        });
        assert.equal(objective.statusCode, 200, objective.body);
        assert.deepEqual(objective.json(), binding.objective);
      }
    } finally {
      await app.close();
      await other.close();
      await runtime.dispose();
      await db.close();
    }
  },
);
