import { test, expect } from "@playwright/test";
const token = "synthetic-browser-user-token-000000000";
test("run complete personalized discovery with a local source, without model or external calls", async ({
  page,
  request,
}, info) => {
  const headers = { authorization: "Bearer " + token },
    id = "orchestration-" + info.project.name,
    label = "Orchestration " + info.project.name;
  expect(
    (
      await request.post("/api/v1/topics", {
        headers,
        data: { id, label, kind: "concept" },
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
            key: "orchestration-focus",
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
      name: "Orchestration " + info.project.name,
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
  await page.goto("/");
  await page.getByLabel("Access token").fill(token);
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  await page.getByLabel("Discovery learning minutes").fill("60");
  await page
    .getByRole("button", { name: "Run personalized discovery" })
    .click();
  await expect(page.getByText(/Discovery cycle succeeded/)).toBeVisible();
  const runs = await request.get("/api/v1/knowledge/orchestration/runs", {
    headers,
  });
  const latest = (await runs.json())[0];
  expect(latest.metrics.externalQueries).toBe(0);
  expect(latest.metrics.modelCalls).toBe(0);
  expect(latest.metrics.qualified).toBeGreaterThan(0);
  expect(
    (
      await request.post("/api/v1/events", {
        headers,
        data: {
          id: "clear-" + id,
          type: "context.cleared",
          key: "orchestration-focus",
          occurredAt: new Date().toISOString(),
        },
      })
    ).ok(),
  ).toBeTruthy();
});
