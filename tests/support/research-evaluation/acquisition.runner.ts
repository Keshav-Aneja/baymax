import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  Document,
  GatewayCapability,
  GatewaySearchResult,
} from "@baymax/contracts/knowledge-opportunities";
import { runLearningCase } from "./learning.runner.ts";
import { scoreLearning } from "./learning.scoring.ts";
import { acquisitionReplay, validateCapture } from "./acquisition.replay.ts";
import {
  Outcome,
  type Outcome as OutcomeType,
} from "./acquisition.validators.ts";
import { AttemptJournal } from "./acquisition.attempts.ts";
import {
  acquisitionCases,
  type AcquisitionCase,
  type AcquisitionArm,
} from "./acquisition-cases.ts";
import {
  summarizeAcquisition,
  type ArmSummary,
} from "./acquisition.metrics.ts";
const at = "2027-01-02T00:00:00Z";

export async function runAcquisitionArm(
  c: AcquisitionCase,
  arm: AcquisitionArm,
  journal: AttemptJournal,
): Promise<ArmSummary> {
  assert.ok(
    arm.captures.length <= 2 && arm.captures.every((f) => f.slot.limit === 10),
    "Unequal or excess acquisition allocation",
  );
  const replay = acquisitionReplay(arm.captures, at),
    outcomes: OutcomeType[] = [];
  const start = performance.now();
  const top5 = { relevant: 0, retained: 0 };
  let relevantLeads = 0;
  const obs = await runLearningCase(
    c.input,
    {
      arm: arm.seedIds.length ? "seed" : "cold-legacy",
      minutes: 60,
      reverse: false,
      requestKey: "acquisition",
      intentOnly: true,
      treatment: "phase06-shadow",
    },
    true,
    {
      replay,
      seedIds: arm.seedIds,
      acquire: async (call) => {
        const caps = GatewayCapability.array().parse(
          await call("/knowledge/research-gateway/capabilities"),
        );
        for (const fixture of arm.captures) {
          const slot = validateCapture(fixture, at),
            cap = caps.find((x) => x.provider === slot.provider);
          assert.ok(
            cap?.enabled,
            "Only approved enabled providers are in this offline matrix",
          );
          if (
            !(await journal.reserve(
              c.input.id,
              arm.id,
              slot,
              new Date().toISOString(),
            ))
          )
            throw Error("Attempt already reserved; do not resend");
          const before = Document.array().parse(
              await call("/knowledge/documents"),
            ),
            callAt = performance.now();
          let execution;
          try {
            const result = GatewaySearchResult.parse(
              await call("/knowledge/research-gateway/search", {
                query: slot.query.text,
                providers: [slot.provider],
                limit: slot.limit,
                consent: true,
              }),
            );
            execution = result.executions[0];
            assert.ok(execution && result.executions.length === 1);
            await journal.finish(c.input.id, arm.id, slot, execution);
          } catch (error) {
            await journal.recover(c.input.id, arm.id, slot);
            throw error;
          }
          const after = Document.array().parse(
            await call("/knowledge/documents"),
          );
          const docs = after.filter((d) =>
              execution.documentIds.includes(d.id),
            ),
            newDocs = docs.filter(
              (d) =>
                !before.some((b) => b.id === d.id && b.version === d.version),
            );
          relevantLeads += newDocs.filter(
            (d) =>
              d.content.discoveryOnly &&
              c.relevantLeads.includes(d.content.canonicalUrl),
          ).length;
          const supports = newDocs.filter(
            (d) =>
              !d.content.discoveryOnly &&
              Boolean(d.content.description) &&
              c.relevantPapers.includes(d.content.canonicalUrl),
          );
          const first5 = execution.documentIds
            .slice(0, 5)
            .flatMap((id) => docs.find((d) => d.id === id) ?? []);
          top5.retained += first5.length;
          top5.relevant += first5.filter(
            (d) =>
              !d.content.discoveryOnly &&
              c.relevantPapers.includes(d.content.canonicalUrl),
          ).length;
          outcomes.push(
            Outcome.parse({
              armId: arm.id,
              caseId: c.input.id,
              publicQueryId: slot.query.id,
              provider: slot.provider,
              executionStatus:
                execution.status === "reserved" ? "unknown" : execution.status,
              attemptCount: 1,
              reservedCount: Number(execution.reserved),
              returnedCount:
                fixture.status === 200
                  ? slot.provider === "arxiv"
                    ? (fixture.body.match(/<entry>/g) ?? []).length
                    : (fixture.body.match(/"DOI":/g) ?? []).length
                  : 0,
              retainedCount: docs.length,
              newVersions: execution.inserted + execution.revised,
              duplicateCount: execution.unchanged,
              leads: docs.filter((d) => d.content.discoveryOnly).length,
              eligibleVersions: newDocs.filter(
                (d) =>
                  !d.content.discoveryOnly && Boolean(d.content.description),
              ).length,
              relevantAtLevel: supports.length,
              newlySupportedCriteria: 0,
              newlyDeliveredEssentials: 0,
              elapsedMs: Math.round(performance.now() - callAt),
              ...(execution.reason ? { blockedReason: execution.reason } : {}),
            }),
          );
        }
      },
    },
  );
  assert.equal(obs.outboundAttempts, arm.captures.length);
  const score = scoreLearning(c.input, c.rubric, obs);
  const stages = score.outcomes.reduce<Record<string, number>>(
    (m, o) => ({ ...m, [o.stage]: (m[o.stage] ?? 0) + 1 }),
    {},
  );
  // Per-slot support is attributable only when a single evidence-bearing slot introduced the relevant version.
  const evidenceSlots = outcomes.filter((o) => o.relevantAtLevel > 0);
  const goldSupported = score.outcomes.filter((o) =>
    ["atom", "selection", "time", "handoff", "delivered"].includes(o.stage),
  ).length;
  const supported = obs.objectiveShadows
    .flatMap((s) => s.verdict.research.facets.flatMap((f) => f.results))
    .filter((r) => r.result.state === "supported").length;
  if (evidenceSlots.length === 1 && arm.seedIds.length === 0) {
    const slot = evidenceSlots[0];
    assert.ok(slot);
    slot.newlySupportedCriteria = supported;
    slot.newlyDeliveredEssentials = score.coverage.numerator;
  }
  const sum = (
    k:
      | "attemptCount"
      | "reservedCount"
      | "retainedCount"
      | "eligibleVersions"
      | "relevantAtLevel"
      | "duplicateCount"
      | "leads",
  ) => outcomes.reduce((n, r) => n + r[k], 0);
  return {
    caseId: c.input.id,
    armId: arm.id,
    experiment: arm.experiment,
    side: arm.side,
    stratum: c.stratum,
    attempts: sum("attemptCount"),
    reserved: sum("reservedCount"),
    retained: sum("retainedCount"),
    eligible: sum("eligibleVersions"),
    importedNotes: arm.seedIds.length,
    permittedCorpus: obs.documents.filter(
      (d) => !d.content.discoveryOnly && Boolean(d.content.description),
    ).length,
    relevantAtLevel: sum("relevantAtLevel"),
    relevanceAt5: top5,
    relevantLeads,
    duplicates: sum("duplicateCount"),
    leads: sum("leads"),
    availableGold: score.outcomes.filter((o) => o.stage !== "absent").length,
    delivered: score.coverage.numerator,
    total: score.coverage.denominator,
    novelSupportedCriteria: supported,
    goldSupported,
    citations: {
      valid: score.citations.numerator,
      total: score.citations.denominator,
    },
    elapsedMs: Math.round(performance.now() - start),
    outcomes,
    losses: stages,
  };
}
export async function runAcquisitionExperiment(output: string) {
  const runId = randomUUID(),
    directory = output + ".private-attempts";
  await mkdir(directory, { mode: 0o700 }); // exclusive run marker: no reuse/resend on duplicate CLI invocation
  // Only opaque IDs, limits, and digests are safe to include in a report. Private manifests remain local.
  await writeFile(
    join(directory, "capture-manifest.json"),
    JSON.stringify(
      acquisitionCases.flatMap((c) =>
        c.arms.flatMap((a) => a.captures.map((f) => f.slot.capture)),
      ),
      null,
      2,
    ),
    { flag: "wx", mode: 0o600 },
  );
  const journal = new AttemptJournal(directory, runId),
    rows: ArmSummary[] = [];
  for (const c of acquisitionCases)
    for (const arm of c.arms) {
      const row = await runAcquisitionArm(c, arm, journal);
      rows.push(row);
      console.log(
        c.input.id,
        arm.id,
        row.delivered + "/" + row.total,
        "delivered",
        row.attempts,
        "attempts",
      );
    }
  const report = {
    version: "acquisition-offline-v1",
    mode: "original-synthetic-only",
    decision:
      "keep disabled for production; live permission and locked evidence unavailable",
    limitations: [
      "Returned counts are the bounded synthetic fixture entries, not underlying provider totals. Retained counts come from the gateway.",
      "Synthetic response mappings are controlled hypotheses, not provider performance.",
      "No live calls, no paid/model calls, no new provider activation.",
      "Educational notes are a separate acquisition ceiling; not automatic discovery.",
      "Syntax treatment deferred until approved typed renderer and distinct authorized captures.",
    ],
    rows,
    paired: summarizeAcquisition(rows),
  };
  await writeFile(output, JSON.stringify(report, null, 2) + "\n", {
    flag: "wx",
  });
  return report;
}
