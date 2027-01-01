import { test, expect } from "@playwright/test";
const headers = {
  Authorization: "Bearer synthetic-browser-user-token-000000000",
};
test("temporary budget overrides content depth and clears without changing permanent choices", async ({
  page,
  request,
}, info) => {
  const ctx = async () =>
    (await request.get("/api/v1/context", { headers })).json();
  const prior = await ctx();
  await request.post("/api/v1/events", {
    headers,
    data: {
      id: "base-depth-" + info.project.name,
      type: "preferences.reviewed",
      occurredAt: new Date().toISOString(),
      expectedVersion: prior.profile.version,
      changes: [{ kind: "depth", value: "technical" }],
    },
  });
  await page.goto("/");
  await page.getByLabel("Access token").fill(headers.Authorization.slice(7));
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  const lab = page.getByRole("region", { name: "Temporal context" });
  await lab.getByLabel("Context kind").selectOption("session");
  await lab
    .getByLabel("Context label")
    .fill("Short-session " + info.project.name);
  await lab.getByLabel("Learning budget (minutes)").fill("5");
  await lab.getByLabel("Temporary depth override").selectOption("introductory");
  await lab.getByRole("button", { name: "Save temporary context" }).click();
  await expect(lab.getByText("Current learning budget: 5 min")).toBeVisible();
  let c = await ctx();
  expect(c.profile.contentPreferences.depth.value).toBe("technical");
  expect(c.effective.content.depth.value).toBe("introductory");
  await lab
    .locator(".profile-row")
    .filter({ hasText: "Short-session " + info.project.name })
    .getByRole("button", { name: "Clear context" })
    .click();
  await expect(
    lab.getByText("Current learning budget: not specified"),
  ).toBeVisible();
  c = await ctx();
  expect(c.effective.content.depth.value).toBe("technical");
});
