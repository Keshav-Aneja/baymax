import { test, expect } from "@playwright/test";
const headers = {
  Authorization: "Bearer synthetic-browser-user-token-000000000",
};
test("budgeted related discovery and feedback do not create permanent interests", async ({
  page,
  request,
}, info) => {
  const suffix = info.project.name,
    anchor = "anchor-" + suffix,
    adjacent = "adjacent-" + suffix;
  for (const topic of [
    { id: anchor, label: "Anchor " + suffix, kind: "topic", aliases: [] },
    {
      id: adjacent,
      label: "Adjacent " + suffix,
      kind: "concept",
      aliases: [],
      parentId: anchor,
    },
  ])
    await request.post("/api/v1/topics", { headers, data: topic });
  const ctx = async () =>
    (await request.get("/api/v1/context", { headers })).json();
  const prior = await ctx();
  await request.post("/api/v1/events", {
    headers,
    data: {
      id: "explore-interest-" + suffix,
      type: "preferences.reviewed",
      occurredAt: new Date().toISOString(),
      expectedVersion: prior.profile.version,
      changes: [
        {
          kind: "interest",
          topic: anchor,
          value: "interested",
          priority: "normal",
          mode: "learn",
        },
      ],
    },
  });
  await page.goto("/");
  await page.getByLabel("Access token").fill(headers.Authorization.slice(7));
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  const lab = page.getByRole("region", { name: "Curiosity and exploration" });
  await lab.getByLabel("Exploration budget (%)").fill("40");
  await lab.getByLabel("Edition size").fill("50");
  await lab.getByRole("button", { name: "Save exploration budget" }).click();
  await expect(lab.getByText("Exploration slots: 20")).toBeVisible();
  const row = lab
    .locator(".exploration-candidate")
    .filter({ hasText: "Adjacent " + suffix });
  await expect(row).toBeVisible();
  await row
    .getByRole("button", { name: "Not interesting", exact: true })
    .click();
  await expect(row).toHaveCount(0);
  const current = await ctx();
  expect(
    current.profile.exploration.some(
      (e: { topicId: string; rating: string }) =>
        e.topicId === adjacent && e.rating === "not-interesting",
    ),
  ).toBeTruthy();
  expect(
    current.profile.preferences.some(
      (e: { topicId: string }) => e.topicId === adjacent,
    ),
  ).toBeFalsy();
  await lab
    .locator(".profile-row")
    .filter({ hasText: "Adjacent " + suffix })
    .getByRole("button", { name: "Reset exploration feedback" })
    .click();
  await expect(row).toBeVisible();
});
