import { test, expect } from "@playwright/test";
const headers = {
  Authorization: "Bearer synthetic-browser-user-token-000000000",
};
test("consolidation reveals explicit-vs-observed disagreement, correction and compact context", async ({
  page,
  request,
}, info) => {
  const id = "conflict-" + info.project.name;
  await request.post("/api/v1/topics", {
    headers,
    data: { id, label: id, kind: "topic", aliases: [] },
  });
  const post = (data: object) =>
    request.post("/api/v1/events", { headers, data });
  const occurredAt = new Date().toISOString();
  await post({
    id: "exclude-" + id,
    occurredAt,
    type: "preference.declared",
    topicId: id,
    value: "excluded",
  });
  for (let i = 0; i < 3; i++)
    await post({
      id: id + "-" + i,
      occurredAt,
      type: "interaction.observed",
      topicId: id,
      contentId: id + "-article-" + i,
      action: "useful",
      metadata: {},
    });
  await page.goto("/");
  await page.getByLabel("Access token").fill(headers.Authorization.slice(7));
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  const lab = page.getByRole("region", { name: "Profile consolidation" });
  await lab.getByRole("button", { name: "Consolidate profile now" }).click();
  const row = lab
    .locator(".profile-row")
    .filter({ hasText: id + " · explicit behaviour conflict" });
  await expect(row).toBeVisible();
  await row
    .getByRole("button", { name: "Keep explicit and ignore signal" })
    .click();
  await expect(lab.getByRole("status")).toContainText("Recorded");
  await lab.getByRole("button", { name: "Consolidate profile now" }).click();
  await expect(row).toHaveCount(0);
  await lab.getByRole("button", { name: "Inspect compact context" }).click();
  await expect(lab.locator("pre")).toContainText(id);
  const compact = await (
    await request.get("/api/v1/context/compact?limit=1", { headers })
  ).json();
  expect(compact.exclusions).toContain(id);
  expect(
    compact.interests.every((x: { topicId: string }) => x.topicId !== id),
  ).toBeTruthy();
});
