import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { resolve } from "node:path";
import { access, readFile } from "node:fs/promises";
import { chromium, expect } from "@playwright/test";
import type { CurriculumRevision } from "@baymax/contracts/knowledge-opportunities/curriculum";
import { ProgressionDecision } from "@baymax/contracts/learning-sessions/progression";
import type { LessonPublicView } from "@baymax/contracts/learning-sessions/lesson-draft";

/** Use an explicitly provisioned executable or the installed Playwright browser.
 * No downloads or executable discovery from the network. */
export async function launchCurriculumBrowser() {
  const executablePath = process.env.BAYMAX_BROWSER_EXECUTABLE;
  const args = ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"];
  if (!executablePath) return chromium.launch();
  try {
    return await chromium.launch({ executablePath, args });
  } catch (explicitError) {
    const installed = chromium.executablePath();
    if (installed === executablePath) throw explicitError;
    try {
      await access(installed);
    } catch {
      throw explicitError;
    }
    try {
      return await chromium.launch({ executablePath: installed, args });
    } catch (installedError) {
      throw new AggregateError(
        [explicitError, installedError],
        "Explicit browser and locally installed Playwright browser both failed",
      );
    }
  }
}

/**
 * Exercise the built application using an already persisted, genuinely authored
 * curriculum in a live backend. No mock responses, generated learner answers,
 * or additional model calls. Requires npm run build -w @baymax/frontend first.
 */
export async function verifyCurriculumBrowser(input: {
  backendPort: number;
  userToken: string;
  revision: CurriculumRevision;
  approvedLessons?: readonly { ordinal: number; lesson: LessonPublicView }[];
  frontendPort?: number;
  screenshotDirectory?: string;
}) {
  const port = input.frontendPort ?? 5177;
  const url = `http://127.0.0.1:${port}`;
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      ([key]) => !/^BAYMAX_.*(?:KEY|TOKEN|SECRET)(?:_|$)/i.test(key),
    ),
  );
  const frontend = spawn(
    process.execPath,
    [
      resolve("node_modules/vite/bin/vite.js"),
      "preview",
      "--host",
      "127.0.0.1",
      "--port",
      String(port),
      "--strictPort",
    ],
    {
      cwd: resolve("apps/frontend"),
      env: { ...env, BAYMAX_API_PORT: String(input.backendPort) },
      stdio: "ignore",
    },
  );
  let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
  try {
    for (let index = 0; ; index++) {
      if (frontend.exitCode !== null)
        throw new Error("Frontend preview exited unexpectedly");
      try {
        if ((await fetch(url)).ok) break;
      } catch {}
      if (index >= 120) throw new Error("Frontend did not become ready");
      await delay(250);
    }
    browser = await launchCurriculumBrowser();
    const verified = [];
    for (const viewport of [
      { width: 1440, height: 900 },
      { width: 390, height: 844 },
    ]) {
      const page = await browser.newPage({ viewport });
      try {
        await page.goto(url);
        await page.getByLabel("Access token").fill(input.userToken);
        await page
          .getByRole("button", { name: "Connect", exact: true })
          .click();
        const workbench = page.locator(".curriculum-workbench");
        await expect(
          workbench.getByRole("heading", { name: "Learn something, deeply." }),
        ).toBeVisible();
        await workbench
          .getByLabel("Saved curricula")
          .selectOption(input.revision.curriculumId);
        await expect(workbench.locator(".curriculum-summary h3")).toHaveText(
          input.revision.draft.finishLine,
        );
        await expect(workbench.locator(".curriculum-milestone")).toHaveCount(
          input.revision.draft.milestones.length,
        );
        await expect(workbench.locator(".curriculum-day")).toHaveCount(
          input.revision.draft.studyDays.length,
        );
        const environment = workbench.locator(".curriculum-environment");
        await expect(environment).toBeVisible();
        if (input.revision.draft.learningEnvironment) {
          const selection = input.revision.draft.learningEnvironment.selection;
          await expect(
            environment.locator(".curriculum-environment-current"),
          ).toContainText(selection.tool);
          await expect(
            environment.locator(".curriculum-environment-current"),
          ).toContainText(selection.runtime);
          await expect(
            environment.locator(".curriculum-environment-current"),
          ).toContainText(selection.artifactId);
          await expect(
            environment.locator(".curriculum-environment-current"),
          ).toContainText("owner-reported only");
        } else
          await expect(environment).toContainText(
            "No environment has been selected.",
          );
        await environment.locator("summary").click();
        await expect(
          environment.getByRole("button", {
            name: "Save environment selection",
          }),
        ).toBeDisabled();
        await expect(environment.getByLabel("Setup observation")).toHaveValue(
          input.revision.draft.learningEnvironment?.selection.setup.status ??
            "planned",
        );
        await environment.locator("summary").click();
        let progression: ProgressionDecision | undefined;
        if (
          input.revision.draft.studyDays.some(
            (day) => day.learningUnits?.length,
          )
        ) {
          const result = page.waitForResponse(
            (response) =>
              response
                .url()
                .includes(
                  `/learning/curricula/${encodeURIComponent(input.revision.curriculumId)}/progression`,
                ) && response.request().method() === "POST",
          );
          await workbench
            .getByRole("button", { name: "Refresh reviewed unit progress" })
            .click();
          const response = await result;
          if (!response.ok())
            throw new Error(
              `Actual unit progress request failed: ${response.status()}`,
            );
          progression = ProgressionDecision.parse(await response.json());
          expect(progression.curriculumRevision).toBe(input.revision.revision);
          await expect(
            workbench.getByRole("button", {
              name: "Refresh reviewed unit progress",
            }),
          ).toBeEnabled();
        }
        for (const day of input.revision.draft.studyDays) {
          await workbench
            .getByRole("button", { name: new RegExp(`^Day ${day.day}( |$)`) })
            .click();
          await expect(
            workbench.locator(".curriculum-day-detail h4"),
          ).toHaveText(day.promise);
          await expect(
            workbench.locator(".curriculum-criterion"),
          ).toContainText(day.completionCriterion);
          await expect(
            workbench.locator(".curriculum-activities li"),
          ).toHaveCount(day.activities.length);
          if (day.learningUnits) {
            const unitButtons = workbench.locator(".curriculum-unit");
            await expect(unitButtons).toHaveCount(day.learningUnits.length);
            for (const [index, unit] of day.learningUnits.entries()) {
              await unitButtons.nth(index).click();
              await expect(unitButtons.nth(index)).toHaveAttribute(
                "aria-pressed",
                "true",
              );
              const statusRows = progression?.unitProgress?.filter(
                (entry) => entry.unitId === unit.id,
              );
              const expectedStatus = !statusRows?.length
                ? "unknown"
                : statusRows.some((row) => row.status === "unresolved")
                  ? "unresolved"
                  : statusRows.every(
                        (row) => row.status === "reviewed-satisfied",
                      )
                    ? "reviewed-satisfied"
                    : "not-reviewed";
              await expect(
                unitButtons.nth(index).locator(".curriculum-unit-status"),
              ).toHaveAttribute("data-status", expectedStatus);
              await expect(
                workbench.locator(".curriculum-unit-detail h5"),
              ).toHaveText(unit.title);
              await expect(
                workbench.locator(".curriculum-unit-detail"),
              ).toContainText(unit.criterion.description);
              await expect(
                workbench.locator(".curriculum-unit-detail"),
              ).toContainText(unit.successCondition);
            }
          }
          const fits = await workbench.evaluate(
            (element) => element.scrollWidth <= element.clientWidth + 1,
          );
          if (!fits)
            throw new Error(
              `Curriculum overflows at viewport width ${viewport.width}`,
            );
        }
        const firstDay = input.revision.draft.studyDays[0];
        if (firstDay)
          await workbench
            .getByRole("button", {
              name: new RegExp(`^Day ${firstDay.day}( |$)`),
            })
            .click();
        if (input.screenshotDirectory)
          await workbench.screenshot({
            path: resolve(
              input.screenshotDirectory,
              `curriculum-${viewport.width}.png`,
            ),
          });
        let approvedLessons = 0,
          interactiveBlocks = 0,
          matrixExamples = 0,
          qualitativeSteps = 0;
        for (const item of input.approvedLessons ?? []) {
          if (item.lesson.status !== "approved-rich-candidate")
            throw new Error(
              "Browser verification requires a genuinely owner-approved lesson",
            );
          const day = input.revision.draft.studyDays.find(
            (entry) => entry.ordinal === item.ordinal,
          );
          if (!day)
            throw new Error(
              "Lesson ordinal is outside the actual first study week",
            );
          await workbench
            .getByRole("button", { name: new RegExp(`^Day ${day.day}( |$)`) })
            .click();
          if (item.lesson.session.unitId) {
            const unitIndex =
              day.learningUnits?.findIndex(
                (unit) => unit.id === item.lesson.session.unitId,
              ) ?? -1;
            if (unitIndex < 0)
              throw new Error(
                "Approved lesson is outside the exact unit sequence",
              );
            await workbench.locator(".curriculum-unit").nth(unitIndex).click();
          }
          await workbench
            .getByRole("button", { name: "Open saved lesson", exact: true })
            .click();
          await expect(
            workbench.locator("#curriculum-lesson-heading"),
          ).toHaveText(item.lesson.session.title);
          await expect(
            workbench.locator("#curriculum-lesson-heading"),
          ).toBeVisible();
          const shortcut = workbench.locator(".curriculum-study-shortcut");
          const studyButton = shortcut.getByRole("button", {
            name: item.lesson.session.unitId
              ? "Study this unit"
              : "Study this day",
            exact: true,
          });
          await expect(studyButton).toBeVisible();
          await studyButton.focus();
          await studyButton.press("Enter");
          const lessonHeading = workbench.locator("#curriculum-lesson-heading");
          await expect(lessonHeading).toBeFocused();
          await expect(lessonHeading).toBeInViewport();
          const back = workbench.getByRole("button", {
            name: "Back to day and unit list",
            exact: true,
          });
          await back.focus();
          await back.press("Enter");
          await expect(
            workbench.locator("#curriculum-first-week"),
          ).toBeFocused();
          await expect(
            workbench.locator("#curriculum-first-week"),
          ).toBeInViewport();
          await studyButton.click();
          await expect(lessonHeading).toBeFocused();
          await expect(workbench.locator(".curriculum-block")).toHaveCount(
            item.lesson.blocks.length,
          );
          await expect(
            workbench.getByText("Owner-approved study session", {
              exact: true,
            }),
          ).toBeVisible();
          for (const [blockIndex, block] of item.lesson.blocks.entries()) {
            const card = workbench
              .locator("article.curriculum-block")
              .nth(blockIndex);
            await expect(
              card.getByRole("heading", { name: block.title, exact: true }),
            ).toBeVisible();
            if (block.kind === "mechanism") {
              const secondStep = block.steps[1];
              await card
                .getByRole("button", { name: "Next step →", exact: true })
                .click();
              if (secondStep)
                await expect(
                  card.locator(".curriculum-mechanism-detail h5"),
                ).toContainText(secondStep.label);
              interactiveBlocks++;
            } else if (block.kind === "worked-example") {
              await card
                .getByRole("button", {
                  name: "Reveal working",
                  exact: true,
                })
                .click();
              await expect(
                card.getByText(block.interpretation, { exact: true }),
              ).toBeVisible();
              await expect(
                card.locator(".curriculum-matrix-operation"),
              ).toHaveCount(block.matrixCalculations.length);
              for (const [
                matrixIndex,
                matrix,
              ] of block.matrixCalculations.entries()) {
                const operation = card
                  .locator(".curriculum-matrix-operation")
                  .nth(matrixIndex);
                await expect(
                  operation.getByRole("heading", {
                    name: matrix.label,
                    exact: true,
                  }),
                ).toBeVisible();
                await expect(
                  operation.locator(".curriculum-matrix-provenance"),
                ).toHaveCount(
                  matrix.computedBy === "deterministic-matrix-v1" ? 1 : 0,
                );
                const resultRows = operation
                  .locator(".curriculum-matrix-table")
                  .filter({
                    has: page.locator("caption").filter({ hasText: /^Result/ }),
                  })
                  .locator("tbody tr");
                await expect(resultRows).toHaveCount(matrix.result.length);
                for (const [rowIndex, row] of matrix.result.entries()) {
                  const cells = resultRows.nth(rowIndex).locator("td");
                  await expect(cells).toHaveCount(row.length);
                  for (const [columnIndex, value] of row.entries())
                    await expect(cells.nth(columnIndex)).toHaveAttribute(
                      "aria-label",
                      value === null
                        ? "Masked entry, negative infinity"
                        : String(value),
                    );
                }
                if (matrix.operation === "matmul") {
                  const row = matrix.result.length - 1;
                  const column = matrix.result[0]!.length - 1;
                  await operation
                    .getByLabel("Result row")
                    .selectOption(String(row));
                  await operation
                    .getByLabel("Result column")
                    .selectOption(String(column));
                  const highlighted = operation.locator(
                    ".curriculum-matrix-highlight",
                  );
                  await expect(highlighted).toHaveCount(
                    matrix.left[row]!.length + matrix.right.length + 1,
                  );
                  await expect(
                    resultRows.nth(row).locator("td").nth(column),
                  ).toHaveClass("curriculum-matrix-highlight");
                  const terms = operation.locator(
                    ".curriculum-matrix-terms li",
                  );
                  await expect(terms).toHaveCount(matrix.left[row]!.length);
                  let sum = 0;
                  for (const [index, left] of matrix.left[row]!.entries()) {
                    const right = matrix.right[index]![column]!;
                    sum += left * right;
                    await expect(terms.nth(index)).toHaveAttribute(
                      "title",
                      `${left} × ${right} = ${left * right}`,
                    );
                  }
                  await expect(
                    operation.locator(".curriculum-matrix-sum"),
                  ).toHaveAttribute("title", String(sum));
                }
                if (
                  matrix.operation === "add" ||
                  matrix.operation === "add-row-bias"
                ) {
                  const row = matrix.result.length - 1;
                  const column = matrix.result[0]!.length - 1;
                  await operation
                    .getByLabel("Result row")
                    .selectOption(String(row));
                  await operation
                    .getByLabel("Result column")
                    .selectOption(String(column));
                  await expect(
                    operation.locator(".curriculum-matrix-highlight"),
                  ).toHaveCount(3);
                  await expect(
                    resultRows.nth(row).locator("td").nth(column),
                  ).toHaveClass("curriculum-matrix-highlight");
                  const left =
                    matrix.operation === "add"
                      ? matrix.left[row]![column]!
                      : matrix.matrix[row]![column]!;
                  const right =
                    matrix.operation === "add"
                      ? matrix.right[row]![column]!
                      : matrix.bias[column]!;
                  await expect(
                    operation.locator(".curriculum-matrix-addition"),
                  ).toHaveAttribute(
                    "title",
                    `${left} + ${right} = ${left + right}`,
                  );
                }
                matrixExamples++;
              }
              const reasoning = card.locator(".curriculum-reasoning > li");
              await expect(reasoning).toHaveCount(block.reasoning.length);
              for (const [index, step] of block.reasoning.entries()) {
                await expect(
                  reasoning
                    .nth(index)
                    .locator(".curriculum-reasoning-flow > div")
                    .last()
                    .locator("p"),
                ).toHaveText(step.output);
                qualitativeSteps++;
              }
              if (block.whatIf) {
                const slider = card.locator('input[type="range"]');
                const initial = await slider.inputValue();
                await slider.focus();
                await slider.press(
                  Number(initial) === block.whatIf.max ? "Home" : "End",
                );
                const current = Number(await slider.inputValue());
                const expected = await page.evaluate(
                  ({ value, multiplier }) =>
                    new Intl.NumberFormat(undefined, {
                      maximumFractionDigits: 5,
                    }).format(value * multiplier),
                  { value: current, multiplier: block.whatIf.multiplier },
                );
                await expect(
                  card.locator(".curriculum-calculator-output"),
                ).toContainText(expected);
                if (
                  Number(initial) === current &&
                  block.whatIf.max > block.whatIf.min
                )
                  throw new Error(
                    "Calculator did not respond to keyboard input",
                  );
                interactiveBlocks++;
              }
            } else if (block.kind === "lab") {
              await expect(
                card.locator(".curriculum-lab-steps li"),
              ).toHaveCount(block.steps.length);
              const references = card.locator(".curriculum-lab-reference");
              await expect(references).toHaveCount(
                block.referenceMatrices ? 1 : 0,
              );
              if (block.referenceMatrices) {
                await references.locator("summary").click();
                await expect(references.locator("pre code")).toHaveText(
                  JSON.stringify(block.referenceMatrices, null, 2),
                  { useInnerText: true },
                );
                const download = page.waitForEvent("download");
                await references
                  .getByRole("button", { name: "Download reference.json" })
                  .click();
                const referenceFile = await download;
                expect(referenceFile.suggestedFilename()).toBe(
                  "reference.json",
                );
                expect(await readFile(await referenceFile.path(), "utf8")).toBe(
                  JSON.stringify(block.referenceMatrices, null, 2),
                );
              }
              await card
                .getByText("Compare your results", { exact: true })
                .click();
              await expect(
                card.getByText(block.successCondition, { exact: false }),
              ).toBeVisible();
            }
          }
          await expect(workbench.locator("#curriculum-answer")).toBeVisible();
          await expect(
            workbench.getByLabel(item.lesson.check.prompt),
          ).toBeVisible();
          await expect(
            workbench.getByRole("button", {
              name: "Submit my response",
              exact: true,
            }),
          ).toBeVisible();
          if (item.lesson.session.unitId)
            await expect(
              workbench
                .locator(".curriculum-practice")
                .filter({ has: page.locator("#curriculum-answer") }),
            ).toContainText(
              "This response is scoped to this exact unit; it does not complete the day.",
            );
          const fits = await workbench.evaluate(
            (element) => element.scrollWidth <= element.clientWidth + 1,
          );
          if (!fits)
            throw new Error(
              `Approved lesson overflows at viewport width ${viewport.width}`,
            );
          if (input.screenshotDirectory)
            await workbench.screenshot({
              path: resolve(
                input.screenshotDirectory,
                `lesson-${item.ordinal}${item.lesson.session.unitOrdinal ? `-unit-${item.lesson.session.unitOrdinal}` : ""}-${viewport.width}.png`,
              ),
            });
          approvedLessons++;
        }
        verified.push({
          viewport,
          studyDays: input.revision.draft.studyDays.length,
          milestones: input.revision.draft.milestones.length,
          approvedLessons,
          interactiveBlocks,
          matrixExamples,
          qualitativeSteps,
        });
      } finally {
        await page.close();
      }
    }
    return verified;
  } finally {
    await browser?.close();
    if (frontend.exitCode === null) {
      const exit = once(frontend, "exit");
      frontend.kill("SIGTERM");
      await exit;
    }
  }
}
