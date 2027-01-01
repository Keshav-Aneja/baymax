import { test, expect } from "@playwright/test";
const token = "synthetic-browser-user-token-000000000";
test("search a persisted source document from the built browser", async ({
  page,
  request,
}, info) => {
  const headers = { authorization: "Bearer " + token };
  const source = await request.post("/api/v1/knowledge/sources", {
    headers,
    data: {
      kind: "manual",
      name: "Search " + info.project.name,
      access: "private",
    },
  });
  expect(source.ok()).toBeTruthy();
  const { id } = await source.json();
  const title = "Indexable fixture " + info.project.name;
  const imported = await request.post("/api/v1/knowledge/imports", {
    headers,
    data: {
      sourceId: id,
      document: {
        title,
        canonicalUrl: "https://example.org/search-" + info.project.name,
        type: "article",
        access: "private",
      },
    },
  });
  expect(imported.ok()).toBeTruthy();
  await page.goto("/");
  await page.getByLabel("Access token").fill(token);
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  await page.getByLabel("Search corpus").fill(title);
  await page
    .getByRole("button", { name: "Search knowledge", exact: true })
    .click();
  await expect(page.getByText(title, { exact: true })).toBeVisible();
});
