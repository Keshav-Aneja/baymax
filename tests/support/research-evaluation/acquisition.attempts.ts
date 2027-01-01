import {
  mkdir,
  open,
  readFile,
  link,
  unlink,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import { randomUUID, createHash } from "node:crypto";
import { AttemptRecord, type Slot } from "./acquisition.validators.ts";
import type { ToolExecution } from "@baymax/contracts/knowledge-opportunities";
/** Private, exclusive attempt manifest. Intent is durable before dispatch; no ambiguous resend. */
export class AttemptJournal {
  constructor(
    private readonly directory: string,
    private readonly runId: string,
  ) {}
  private path(caseId: string, armId: string, slotId: string) {
    const safe = AttemptRecord.pick({
      caseId: true,
      armId: true,
      slotId: true,
    }).parse({ caseId, armId, slotId });
    return join(
      this.directory,
      createHash("sha256")
        .update(
          JSON.stringify([this.runId, safe.caseId, safe.armId, safe.slotId]),
        )
        .digest("hex") + ".json",
    );
  }
  private async syncDirectory() {
    const fd = await open(this.directory, "r");
    try {
      await fd.sync();
    } finally {
      await fd.close();
    }
  }
  async reserve(caseId: string, armId: string, slot: Slot, at: string) {
    await mkdir(this.directory, { recursive: true, mode: 0o700 });
    const record = AttemptRecord.parse({
      runId: this.runId,
      caseId,
      armId,
      slotId: slot.id,
      publicQueryId: slot.query.id,
      provider: slot.provider,
      status: "intent",
      executionIds: [],
      at,
    });
    const path = this.path(caseId, armId, slot.id);
    const file = await open(path, "wx", 0o600).catch((error) => {
      if (error instanceof Error && "code" in error && error.code === "EEXIST")
        return undefined;
      throw error;
    });
    if (!file) return false;
    try {
      await file.writeFile(JSON.stringify(record));
      await file.sync();
    } finally {
      await file.close();
    }
    await this.syncDirectory();
    return true;
  }
  async finish(
    caseId: string,
    armId: string,
    slot: Slot,
    execution: ToolExecution | undefined,
  ) {
    const path = this.path(caseId, armId, slot.id);
    const prior = AttemptRecord.parse(JSON.parse(await readFile(path, "utf8")));
    if (prior.status !== "intent")
      throw Error("Attempt already settled or unknown");
    if (execution && execution.provider !== prior.provider)
      throw Error("Execution provider does not match reserved slot");
    const next = AttemptRecord.parse({
      ...prior,
      status: execution ? "settled" : "unknown",
      executionIds: execution ? [execution.id] : [],
    });
    const temp = path + "." + randomUUID() + ".tmp";
    await writeFile(temp, JSON.stringify(next), {
      mode: 0o600,
      flag: "wx",
      flush: true,
    });
    try {
      await link(temp, path + ".result");
      await this.syncDirectory();
    } finally {
      await unlink(temp);
    }
  }
  async recover(caseId: string, armId: string, slot: Slot) {
    const path = this.path(caseId, armId, slot.id);
    const readTerminal = async () => {
      try {
        return AttemptRecord.parse(
          JSON.parse(await readFile(path + ".result", "utf8")),
        );
      } catch (cause) {
        if (
          cause instanceof Error &&
          "code" in cause &&
          cause.code === "ENOENT"
        )
          return undefined;
        throw cause;
      }
    };
    const terminal = await readTerminal();
    if (terminal) return terminal.status;
    try {
      await this.finish(caseId, armId, slot, undefined);
    } catch (cause) {
      const settled = await readTerminal();
      if (settled) return settled.status;
      throw cause;
    }
    return "unknown" as const;
  }
}
