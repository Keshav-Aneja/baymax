import { test, expect } from "@playwright/test";
const token = "synthetic-browser-user-token-000000000";
test("qualify source evidence for a learning objective and defer it in the browser", async ({
  page,
  request,
}, info) => {
  const headers = { authorization: "Bearer " + token },
    id = "opportunity-" + info.project.name,
    label = "Opportunity " + info.project.name;
  expect(
    (
      await request.post("/api/v1/topics", {
        headers,
        data: { id, label, kind: "concept", aliases: [] },
      })
    ).ok(),
  ).toBeTruthy();
  expect(
    (
      await request.post("/api/v1/events", {
        headers,
        data: {
          id: "focus-" + id,
          type: "context.set",
          setting: {
            key: "bank-test-focus",
            kind: "focus",
            label,
            topicId: id,
            ttlMinutes: 60,
          },
          occurredAt: new Date().toISOString(),
        },
      })
    ).ok(),
  ).toBeTruthy();
  const source = await request.post("/api/v1/knowledge/sources", {
    headers,
    data: {
      kind: "manual",
      name: "Bank " + info.project.name,
      access: "private",
    },
  });
  const { id: sourceId } = await source.json();
  expect(
    (
      await request.post("/api/v1/knowledge/imports", {
        headers,
        data: {
          sourceId,
          document: {
            title: label + " research",
            canonicalUrl: "https://example.org/" + id,
            type: "research_paper",
          },
        },
      })
    ).ok(),
  ).toBeTruthy();
  expect(
    (
      await request.post("/api/v1/knowledge/learning/plan", {
        headers,
        data: { maxMinutes: 120, maxIntents: 20 },
      })
    ).ok(),
  ).toBeTruthy();
  await page.goto("/");
  await page.getByLabel("Access token").fill(token);
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  await page.getByRole("button", { name: "Build opportunity bank" }).click();
  const section = page.locator("section").filter({
    has: page.getByRole("heading", { name: "Knowledge opportunity bank" }),
  });
  const row = section
    .locator("li")
    .filter({ hasText: "Advance current focus: " + label });
  await expect(row).toContainText("qualified");
  await expect(row).toContainText("1 candidate(s)");
  await row.getByRole("button", { name: "Defer opportunity" }).click();
  await expect(row).toContainText("deferred");
  expect(
    (
      await request.post("/api/v1/events", {
        headers,
        data: {
          id: "clear-" + id,
          type: "context.cleared",
          key: "bank-test-focus",
          occurredAt: new Date().toISOString(),
        },
      })
    ).ok(),
  ).toBeTruthy();
});
