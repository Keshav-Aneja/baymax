import { test, expect } from "@playwright/test";
const token = "synthetic-browser-user-token-000000000";

test("register and import a private document through the built browser app", async ({
  page,
}, info) => {
  const name = "Manual " + info.project.name;
  const title = "Private metadata " + info.project.name;
  await page.goto("/");
  await page.getByLabel("Access token").fill(token);
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  await page.getByLabel("Source name", { exact: true }).fill(name);
  await page
    .getByRole("button", { name: "Register source", exact: true })
    .click();
  await expect(
    page.getByText("Source registered.", { exact: true }),
  ).toBeVisible();
  await page.getByLabel("Document title", { exact: true }).fill(title);
  await page
    .getByLabel("Document URL", { exact: true })
    .fill("https://example.org/layer2-" + info.project.name);
  await page
    .getByRole("button", { name: "Import document", exact: true })
    .click();
  await expect(page.getByText(title + " · v1", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Import document", exact: true })
    .click();
  await expect(page.getByText(title + " · v1", { exact: true })).toHaveCount(1);
});
