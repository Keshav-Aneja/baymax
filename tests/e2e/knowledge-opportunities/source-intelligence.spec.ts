import { test, expect } from "@playwright/test";
const token = "synthetic-browser-user-token-000000000";
test("discover and evaluate cited source evidence from the browser", async ({
  page,
  request,
}, info) => {
  const headers = { authorization: "Bearer " + token };
  const source = await request.post("/api/v1/knowledge/sources", {
    headers,
    data: {
      kind: "manual",
      name: "Evidence " + info.project.name,
      access: "private",
    },
  });
  const { id } = await source.json();
  const origin = "https://citation-" + info.project.name + ".example";
  const inserted = await request.post("/api/v1/knowledge/imports", {
    headers,
    data: {
      sourceId: id,
      document: {
        title: "Consensus evidence",
        canonicalUrl: "https://example.org/evidence-" + info.project.name,
        type: "article",
        references: [origin + "/paper"],
      },
    },
  });
  expect(inserted.ok()).toBeTruthy();
  await page.goto("/");
  await page.getByLabel("Access token").fill(token);
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  await page.getByRole("button", { name: "Discover cited sources" }).click();
  await expect(page.getByText(origin, { exact: true })).toBeVisible();
  await page.getByLabel("Evaluate source", { exact: true }).selectOption(id);
  await page.getByLabel("Evaluation topic").fill("consensus");
  await page.getByRole("button", { name: "Evaluate evidence" }).click();
  await expect(
    page.getByText("1 relevant documents of 1 sampled", { exact: false }),
  ).toBeVisible();
});
