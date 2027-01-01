import { test, expect } from "@playwright/test";
const token = "synthetic-browser-user-token-000000000";
test("rank, investigate and curate a research run using the built browser UI", async ({
  page,
  request,
}, info) => {
  const headers = { authorization: "Bearer " + token },
    id = "research-" + info.project.name,
    label = "Research ranking " + info.project.name;
  expect(
    (
      await request.post("/api/v1/topics", {
        headers,
        // The fixture label is a unique browser-test name; the actual topic is consensus.
        data: {
          id,
          label,
          kind: "concept",
          aliases: ["Consensus protocols " + info.project.name],
        },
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
            key: "research-test-focus",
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
  try {
    const src = await request.post("/api/v1/knowledge/sources", {
      headers,
      data: { kind: "manual", name: label, access: "private" },
    });
    const { id: sourceId } = await src.json();
    expect(
      (
        await request.post("/api/v1/knowledge/imports", {
          headers,
          data: {
            sourceId,
            document: {
              title: label + " evidence",
              canonicalUrl: "https://example.org/" + id,
              type: "research_paper",
              description: "Consensus protocols coordinate replicated nodes.",
            },
          },
        })
      ).ok(),
    ).toBeTruthy();
    const plan = await request.post("/api/v1/knowledge/learning/plan", {
      headers,
      data: { maxMinutes: 120, maxIntents: 20 },
    });
    expect(plan.ok()).toBeTruthy();
    const { id: planId } = await plan.json();
    expect(
      (
        await request.post("/api/v1/knowledge/opportunities/build", {
          headers,
          data: { planId },
        })
      ).ok(),
    ).toBeTruthy();
    await page.goto("/");
    await page.getByLabel("Access token").fill(token);
    await page.getByRole("button", { name: "Connect", exact: true }).click();
    const panel = page.locator("section").filter({
      has: page.getByRole("heading", {
        name: "Research and curation",
        exact: true,
      }),
    });
    await panel
      .getByRole("button", { name: "Rank research candidates" })
      .click();
    const row = panel
      .locator("li")
      .filter({ hasText: label })
      .filter({ hasText: "pending" })
      .first();
    await expect(row).toContainText("pending");
    await row.getByRole("button", { name: "Start research" }).click();
    await expect(
      panel.getByRole("heading", { name: "Research investigation" }),
    ).toBeVisible();
    await expect(
      panel.getByText(
        "Planner: deterministic. Retrieved material is not yet verified.",
      ),
    ).toBeVisible();
    const researched = panel
      .locator("li")
      .filter({ hasText: label })
      .filter({ hasText: "analyzing" })
      .first();
    await expect(researched).toContainText("analyzing");
    await researched.getByRole("button", { name: "Evaluate evidence" }).click();
    await expect(
      panel.getByRole("heading", { name: "Evidence review" }),
    ).toBeVisible();
    await expect(
      panel.getByText("Consensus protocols coordinate replicated nodes.", {
        exact: true,
      }),
    ).toBeVisible();
    const verified = panel
      .locator("li")
      .filter({ hasText: label })
      .filter({ hasText: "synthesizing" })
      .first();
    await expect(verified).toContainText("synthesizing");
    await verified.getByRole("button", { name: "Build synthesis" }).click();
    await expect(
      panel.getByRole("heading", { name: "Cross-source synthesis" }),
    ).toBeVisible();
    const checking = panel
      .locator("li")
      .filter({ hasText: label })
      .filter({ hasText: "checking_gaps" })
      .first();
    await expect(checking).toContainText("checking_gaps");
    await checking
      .getByRole("button", { name: "Resolve research gaps" })
      .click();
    await expect(
      panel.getByRole("heading", { name: "Research gap resolution" }),
    ).toBeVisible();
    const curating = panel
      .locator("li")
      .filter({ hasText: label })
      .filter({ hasText: "curating" })
      .first();
    await expect(curating).toContainText("curating");
    await curating
      .getByRole("button", { name: "Curate knowledge", exact: true })
      .click();
    await expect(
      panel.getByRole("heading", { name: "Curated knowledge package" }),
    ).toBeVisible();
    await expect(
      panel
        .locator("li")
        .filter({ hasText: label })
        .filter({ hasText: "completed" })
        .first(),
    ).toContainText("completed");
    await panel.getByLabel("Memory search").fill("consensus");
    await panel.getByRole("button", { name: "Search research memory" }).click();
    await expect(
      panel.getByRole("heading", { name: "Research memory" }),
    ).toBeVisible();
    await expect(
      panel
        .getByText("Consensus protocols coordinate replicated nodes.", {
          exact: true,
        })
        .last(),
    ).toBeVisible();
    await panel
      .locator("li")
      .filter({ hasText: label })
      .filter({ hasText: "completed" })
      .first()
      .getByRole("button", { name: "Check package freshness" })
      .click();
    await expect(
      panel.getByText("Package freshness: current", { exact: true }),
    ).toBeVisible();

    await panel
      .locator("li")
      .filter({ hasText: label })
      .filter({ hasText: "completed" })
      .first()
      .getByRole("button", { name: "Validate Layer 4 handoff" })
      .click();
    await expect(
      panel.getByText("Qualified package ready for Layer 4", { exact: true }),
    ).toBeVisible();
    await panel
      .getByRole("button", { name: "Run complete research cycle", exact: true })
      .click();
    await expect(panel.getByText(/^Cycle (completed|partial) ·/)).toBeVisible();
    await panel
      .getByRole("button", { name: "Review research metrics" })
      .click();
    await expect(panel.getByText(/completed cycles ·/)).toBeVisible();
  } finally {
    expect(
      (
        await request.post("/api/v1/events", {
          headers,
          data: {
            id: "clear-" + id,
            type: "context.cleared",
            key: "research-test-focus",
            occurredAt: new Date().toISOString(),
          },
        })
      ).ok(),
    ).toBeTruthy();
  }
});
