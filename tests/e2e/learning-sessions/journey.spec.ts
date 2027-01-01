import { test, expect } from "@playwright/test";
import assert from "node:assert/strict";
import { prepareQueue } from "../../support/learning-sessions/queue.fixture";
import { LearnerContext } from "@baymax/contracts/user-preference-engine";
const token = "synthetic-learning-browser-token-0000";
test("reviewed queue lesson, evidence, keyboard assessment and recovery in built app", async ({
  page,
  request,
}, info) => {
  const headers = { authorization: "Bearer " + token };
  const call = async (path: string, body?: object) => {
    const url = "http://127.0.0.1:3002/api/v1" + path;
    const response =
      body === undefined
        ? await request.get(url, { headers })
        : await request.post(url, { headers, data: body });
    assert.ok(
      response.ok(),
      path + " " + response.status() + " " + (await response.text()),
    );
    return response.json() as Promise<unknown>;
  };
  const context = LearnerContext.parse(await call("/context"));
  // Remove previous synthetic browser goal from active scope before creating the next independent case.
  const old = context.effective.goals.filter((g) => g.status === "active");
  if (old.length)
    await call("/events", {
      id: "pause-goal-" + info.project.name,
      occurredAt: new Date().toISOString(),
      type: "preferences.reviewed",
      expectedVersion: context.profile.version,
      changes: old.map((g) => ({
        kind: "goal",
        topic: g.topicId,
        mode: g.mode,
        objective: g.objective,
        status: "paused",
      })),
    });
  const f = await prepareQueue(call, info.project.name);
  expect(f.handoff.status).toBe("ready");
  await page.goto("http://127.0.0.1:5174");
  await page.getByLabel("Access token").fill(token);
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  const panel = page.getByRole("region", { name: "Your next lesson" });
  await expect(panel).toBeVisible();
  await panel.getByRole("button", { name: "Find next lesson" }).click();
  await panel.getByRole("button", { name: "Open lesson" }).click();
  await expect(panel.getByText(f.question.prompt)).toBeVisible();
  await panel.getByText("Worked example", { exact: true }).click();
  await expect(
    panel.getByText("A worker misses the acknowledgement deadline.", {
      exact: false,
    }),
  ).toBeVisible();
  await panel
    .getByText("Read supporting evidence", { exact: false })
    .first()
    .click();
  await expect(
    panel.getByRole("link", { name: "Source · version 1" }).first(),
  ).toBeVisible();
  const initial = LearnerContext.parse(await call("/context"));
  await panel.getByRole("radio", { name: f.question.options[0] ?? "" }).check();
  // Deliberately lose the committed association response, then retry the same event.
  let lost = false;
  await page.route("**/api/v1/learning/sessions/*/result", async (route) => {
    if (lost) {
      await route.continue();
      return;
    }
    lost = true;
    const result = await route.fetch();
    expect(result.ok()).toBeTruthy();
    await route.abort("failed");
  });
  await panel.getByRole("button", { name: "Check understanding" }).click();
  await expect(
    panel.getByRole("button", { name: "Retry saving result" }),
  ).toBeVisible();
  await panel.getByRole("button", { name: "Retry saving result" }).click();
  await expect(
    panel.getByText("Assessment linked.", { exact: false }),
  ).toBeVisible();
  await expect(panel.getByText("Correct", { exact: true })).toBeVisible();
  const final = LearnerContext.parse(await call("/context"));
  expect(final.profile.version).toBe(initial.profile.version + 1);
  expect(
    final.profile.knowledge.find((k) => k.conceptId === f.question.conceptId)
      ?.attempts,
  ).toBe(1);
  await panel.getByRole("button", { name: "Find next lesson" }).click();
  await expect(
    panel.getByText("No reviewed current unit", { exact: false }),
  ).toBeVisible();
});
