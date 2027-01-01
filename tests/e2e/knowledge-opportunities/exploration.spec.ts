import { test, expect } from "@playwright/test";
const token = "synthetic-browser-user-token-000000000";
test("generate and dismiss unverified curiosity through the browser", async ({
  page,
  request,
}, info) => {
  const headers = { authorization: "Bearer " + token };
  const anchor = "curiosity-" + info.project.name,
    target = "connection-" + info.project.name;
  for (const [id, label] of [
    [anchor, "Curiosity " + info.project.name],
    [target, "Connection " + info.project.name],
  ])
    expect(
      (
        await request.post("/api/v1/topics", {
          headers,
          data: { id, label, kind: "concept" },
        })
      ).ok(),
    ).toBeTruthy();
  for (const event of [
    {
      id: "interest-" + anchor,
      type: "preference.declared",
      topicId: anchor,
      value: "interested",
    },
    {
      id: "budget-" + anchor,
      type: "exploration.budget",
      percent: 40,
      editionSize: 50,
    },
    {
      id: "session-" + anchor,
      type: "context.set",
      setting: {
        key: "curiosity-test",
        kind: "session",
        label: "Curiosity test",
        budgetMinutes: 120,
        ttlMinutes: 60,
      },
    },
    {
      id: "link-" + anchor,
      type: "exploration.linked",
      fromTopicId: anchor,
      toTopicId: target,
      reason: "Potential connection",
    },
  ]) {
    expect(
      (
        await request.post("/api/v1/events", {
          headers,
          data: { ...event, occurredAt: new Date().toISOString() },
        })
      ).ok(),
    ).toBeTruthy();
  }
  await page.goto("/");
  await page.getByLabel("Access token").fill(token);
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  await page
    .getByRole("button", { name: "Generate exploration hypotheses" })
    .click();
  const section = page.locator("section").filter({
    has: page.getByRole("heading", {
      name: "Exploration hypotheses",
      exact: true,
    }),
  });
  await expect(
    section.getByText("Connection " + info.project.name, { exact: true }),
  ).toBeVisible();
  const row = section
    .locator("li")
    .filter({ hasText: "Connection " + info.project.name });
  await row.getByRole("button", { name: "Dismiss" }).click();
  await expect(row).toHaveCount(0);
  expect(
    (
      await request.post("/api/v1/events", {
        headers,
        data: {
          id: "clear-" + anchor,
          type: "context.cleared",
          key: "curiosity-test",
          occurredAt: new Date().toISOString(),
        },
      })
    ).ok(),
  ).toBeTruthy();
});
