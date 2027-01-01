import { test, expect } from "@playwright/test";
const user = "synthetic-browser-user-token-000000000";
const agent = "synthetic-browser-agent-token-00000000";
test("interpret → inspect/edit → apply → context → pause/resume/remove → evidence and historic review", async ({
  page,
  request,
}, testInfo) => {
  const suffix = testInfo.project.name,
    topic = "Database systems " + suffix,
    excluded = "Generic model news " + suffix,
    source = "Example journal " + suffix,
    alias = "DB internals " + suffix;
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const ctx = async (token = user, version?: number) => {
    const response = await request.get(
      "/api/v1/context" + (version === undefined ? "" : "?version=" + version),
      { headers: { Authorization: "Bearer " + token } },
    );
    expect(response.ok()).toBeTruthy();
    return response.json();
  };
  const initial = await ctx();
  const seeded = await request.post("/api/v1/topics", {
    headers: { Authorization: "Bearer " + user },
    data: {
      id: "database-systems-" + suffix,
      label: topic,
      kind: "concept",
      aliases: [alias],
    },
  });
  expect(seeded.status()).toBe(201);
  await page.goto("/");
  await page.getByLabel("Access token").fill(user);
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  await expect(
    page.getByText("Connected to local learner profile."),
  ).toBeVisible();
  await page
    .getByLabel("Learning preferences")
    .fill(
      "I want to learn more about " +
        alias +
        ". Avoid " +
        excluded +
        ". Prefer technical content and practical examples. Goal is to master " +
        alias +
        ". Prefer publications: " +
        source +
        ". Prefer research papers and newsletters.",
    );
  await page.getByRole("button", { name: "Interpret preferences" }).click();
  await expect(
    page.getByRole("heading", { name: /Review changes/ }),
  ).toBeVisible();
  // No implicit side effects before approval.
  expect((await ctx()).profile.version).toBe(initial.profile.version);
  await page
    .locator(".change-card")
    .filter({ has: page.getByText("1. interest", { exact: true }) })
    .getByLabel("Priority")
    .selectOption("high");
  await page.getByRole("button", { name: "Apply reviewed changes" }).click();
  await expect(
    page.getByText(
      "Preferences saved in version " + (initial.profile.version + 1) + ".",
    ),
  ).toBeVisible();
  let current = await ctx(agent);
  const topicId = current.topics.find(
    (t: { label: string }) => t.label === topic,
  ).id;
  const excludedId = current.topics.find(
    (t: { label: string }) => t.label === excluded,
  ).id;
  expect(
    current.effective.interests.find(
      (p: { topicId: string }) => p.topicId === topicId,
    ).priority,
  ).toBe("high");
  expect(current.effective.exclusions).toContain(excludedId);
  expect(
    current.effective.goals.find(
      (g: { topicId: string }) => g.topicId === topicId,
    ).mode,
  ).toBe("mastery");
  expect(
    current.effective.sources.find(
      (s: { source: string }) => s.source === source,
    ).value,
  ).toBe("prefer");
  expect(current.effective.content.depth.value).toBe("technical");
  expect(current.effective.content.styles.value).toContain("practical");
  expect(current.effective.content.formats.value).toEqual([
    "research-paper",
    "newsletter",
  ]);
  expect(topicId).toBe("database-systems-" + suffix);
  const appliedVersion = current.profile.version;
  // UI lifecycle. Each action opens a fresh review rather than silently persisting.
  const row = page
    .locator(".preference-sections .profile-row")
    .filter({ has: page.getByText(topic, { exact: true }) })
    .first();
  await row.getByRole("button", { name: "Pause", exact: true }).click();
  await page.getByRole("button", { name: "Apply reviewed changes" }).click();
  await expect(
    page.getByText(
      "Preferences saved in version " + (appliedVersion + 1) + ".",
    ),
  ).toBeVisible();
  expect(
    (await ctx()).effective.interests.some(
      (p: { topicId: string }) => p.topicId === topicId,
    ),
  ).toBe(false);
  await row.getByRole("button", { name: "Resume", exact: true }).click();
  await page.getByRole("button", { name: "Apply reviewed changes" }).click();
  await expect(
    page.getByText(
      "Preferences saved in version " + (appliedVersion + 2) + ".",
    ),
  ).toBeVisible();
  expect(
    (await ctx()).effective.interests.some(
      (p: { topicId: string }) => p.topicId === topicId,
    ),
  ).toBe(true);
  await row.getByRole("button", { name: "Remove", exact: true }).click();
  await page.getByRole("button", { name: "Apply reviewed changes" }).click();
  await expect(
    page.getByText(
      "Preferences saved in version " + (appliedVersion + 3) + ".",
    ),
  ).toBeVisible();
  current = await ctx();
  expect(
    current.effective.interests.some(
      (p: { topicId: string }) => p.topicId === topicId,
    ),
  ).toBe(false);
  expect(
    current.profile.preferences.find(
      (p: { topicId: string }) => p.topicId === topicId,
    ).status,
  ).toBe("removed");
  expect(
    (await ctx(user, appliedVersion)).effective.interests.some(
      (p: { topicId: string }) => p.topicId === topicId,
    ),
  ).toBe(true);
  // Confirm source text remains auditable from the actual PostgreSQL-backed API.
  const evidence = await request.get("/api/v1/evidence", {
    headers: { Authorization: "Bearer " + user },
  });
  expect(
    (await evidence.json()).some((e: { event: { sourceText?: string } }) =>
      e.event.sourceText?.includes(alias),
    ),
  ).toBe(true);
  await page.getByLabel("Inspect version").selectOption(String(appliedVersion));
  await expect(
    page.locator(".preferences").getByText(topic, { exact: true }),
  ).toBeVisible();
  // Cancellation and unsupported input.
  await page.getByLabel("Learning preferences").fill("I prefer no videos.");
  await page.getByRole("button", { name: "Interpret preferences" }).click();
  await expect(
    page.getByText(/Review the negated content preference manually/),
  ).toBeVisible();
  await page.getByRole("button", { name: "Cancel review" }).click();
  expect((await ctx()).profile.version).toBe(current.profile.version);
  // A second writer changes the version while a review is open; preserve the edited proposal.
  await page
    .getByLabel("Learning preferences")
    .fill("Prefer advanced content.");
  await page.getByRole("button", { name: "Interpret preferences" }).click();
  await expect(
    page.getByRole("heading", { name: /Review changes/ }),
  ).toBeVisible();
  const concurrent = await request.post("/api/v1/events", {
    headers: { Authorization: "Bearer " + user },
    data: {
      id: "concurrent-" + suffix,
      occurredAt: new Date().toISOString(),
      type: "preferences.reviewed",
      expectedVersion: current.profile.version,
      changes: [{ kind: "styles", value: ["visual"] }],
    },
  });
  expect(concurrent.status()).toBe(201);
  await page.getByRole("button", { name: "Apply reviewed changes" }).click();
  await expect(
    page.getByText(
      "Profile changed. Review against the latest version before saving.",
    ),
  ).toBeVisible();
  await page.getByRole("button", { name: "Refresh latest profile" }).click();
  await expect(
    page.getByRole("button", { name: "Review against latest version" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Review against latest version" })
    .click();
  await page.getByRole("button", { name: "Apply reviewed changes" }).click();
  await expect(
    page.getByText(
      "Preferences saved in version " + (current.profile.version + 2) + ".",
    ),
  ).toBeVisible();
  const rebased = await ctx();
  expect(rebased.effective.content.depth.value).toBe("advanced");
  expect(rebased.effective.content.styles.value).toEqual(["visual"]);
  // Actual UI verifies downstream status and does not produce overflow.
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBeTruthy();
  expect(errors).toEqual([]);
});
