import { test, expect } from "@playwright/test";
const token = "synthetic-browser-user-token-000000000";
test("observed reading feedback becomes cautious inference and can be corrected", async ({
  page,
  request,
}, testInfo) => {
  const id = "behaviour-" + testInfo.project.name;
  const headers = { Authorization: "Bearer " + token };
  await request.post("/api/v1/topics", {
    headers,
    data: { id, label: id, kind: "topic", aliases: [] },
  });
  await page.goto("/");
  await page.getByLabel("Access token").fill(token);
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  const lab = page.getByRole("region", { name: "Behaviour intelligence" });
  await lab.getByLabel("Interaction topic").selectOption(id);
  for (let i = 0; i < 3; i++) {
    await lab.getByLabel("Content ID").fill(id + "-" + i);
    await lab.getByRole("button", { name: "Record interaction" }).click();
    await expect(lab.getByRole("status")).toContainText("Recorded");
  }
  let context = await (
    await request.get("/api/v1/context", { headers })
  ).json();
  expect(
    context.effective.interests.some(
      (p: { topicId: string; origin: string }) =>
        p.topicId === id && p.origin === "inferred",
    ),
  ).toBeTruthy();
  const row = lab.locator(".profile-row").filter({ hasText: "topic: " + id });
  await row.getByRole("button", { name: "Ignore signal" }).click();
  await expect(row.getByRole("button", { name: "Allow signal" })).toBeVisible();
  context = await (await request.get("/api/v1/context", { headers })).json();
  expect(
    context.effective.interests.some(
      (p: { topicId: string }) => p.topicId === id,
    ),
  ).toBeFalsy();
});
