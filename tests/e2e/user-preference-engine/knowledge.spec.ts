import { test, expect } from "@playwright/test";
const headers = {
  Authorization: "Bearer synthetic-browser-user-token-000000000",
};
test("practice concept question through browser and receive evidence-backed knowledge update", async ({
  page,
  request,
}, info) => {
  const concept = "knowledge-" + info.project.name,
    id = "question-" + info.project.name,
    prompt = "Which option is an index? " + info.project.name;
  await request.post("/api/v1/topics", {
    headers,
    data: { id: concept, label: concept, kind: "concept", aliases: [] },
  });
  await request.post("/api/v1/assessments/questions", {
    headers,
    data: {
      id,
      conceptId: concept,
      prompt,
      options: ["Lookup structure", "Encryption algorithm"],
      correctIndex: 0,
      explanation: "Index supports efficient lookup.",
      misconceptions: ["", "Confuses indexing with encryption"],
    },
  });
  await page.goto("/");
  await page.getByLabel("Access token").fill(headers.Authorization.slice(7));
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  const lab = page.getByRole("region", { name: "Knowledge intelligence" });
  await lab.getByLabel("Choose assessment").selectOption(id);
  await lab.getByRole("radio", { name: "Encryption algorithm" }).check();
  await lab.getByRole("button", { name: "Submit assessment" }).click();
  await expect(lab.getByText(/Not quite/)).toBeVisible();
  let ctx = await (await request.get("/api/v1/context", { headers })).json();
  expect(
    ctx.profile.knowledge.find(
      (k: { conceptId: string }) => k.conceptId === concept,
    ).misconceptions[0].active,
  ).toBeTruthy();
  await lab.getByRole("radio", { name: "Lookup structure" }).check();
  await lab.getByRole("button", { name: "Submit assessment" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  ctx = await (await request.get("/api/v1/context", { headers })).json();
  const k = ctx.profile.knowledge.find(
    (k: { conceptId: string }) => k.conceptId === concept,
  );
  expect(k.distinctQuestions).toBe(1);
  expect(k.level).toBe("developing");
  expect(k.misconceptions[0].active).toBeFalsy();
});
