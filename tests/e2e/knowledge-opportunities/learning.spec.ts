import { test, expect } from "@playwright/test";
const token = "synthetic-browser-user-token-000000000";
test("generate a learning intent from the actual learner profile", async ({
  page,
  request,
}, info) => {
  const headers = { authorization: "Bearer " + token };
  const id = "planning-" + info.project.name;
  expect(
    (
      await request.post("/api/v1/topics", {
        headers,
        data: {
          id,
          label: "Planning " + info.project.name,
          kind: "concept",
          aliases: [],
        },
      })
    ).ok(),
  ).toBeTruthy();
  expect(
    (
      await request.post("/api/v1/events", {
        headers,
        data: {
          id: "planning-interest-" + info.project.name,
          occurredAt: new Date().toISOString(),
          type: "preference.declared",
          topicId: id,
          value: "interested",
        },
      })
    ).ok(),
  ).toBeTruthy();
  await page.goto("/");
  await page.getByLabel("Access token").fill(token);
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  await page.getByLabel("Learning time budget (minutes)").fill("180");
  await page.getByRole("button", { name: "Build learning plan" }).click();
  await expect(page.getByText(/Learning plan · profile v/)).toBeVisible();
  await expect(
    page.getByText("Understand Planning " + info.project.name, { exact: true }),
  ).toBeVisible();
});
