import type {
  GatewayCapability,
  ToolExecution,
} from "@baymax/contracts/knowledge-opportunities";
import type { GatewayLedger } from "@baymax/knowledge-opportunity-engine/research-gateway";
import type {
  PostgresDatabase,
  PgSession,
} from "../../postgres/database.service.ts";
import { executionRows, quotaRow } from "./ledger.validators.ts";

async function insert(db: PgSession, execution: ToolExecution) {
  await db.execute(
    "INSERT INTO research_tool_executions(id,user_id,provider,started_at,reserved,status,definition) VALUES($1,$2,$3,$4,$5,$6,$7)",
    [
      execution.id,
      execution.userId,
      execution.provider,
      execution.startedAt,
      execution.reserved,
      execution.status,
      JSON.stringify(execution),
    ],
  );
  return execution;
}
export class PostgresGatewayLedger implements GatewayLedger {
  constructor(private readonly database: PostgresDatabase) {}
  reserve(
    execution: ToolExecution,
    capability: Pick<
      GatewayCapability,
      "enabled" | "dailyLimit" | "monthlyLimit" | "minimumIntervalMs"
    >,
  ) {
    return this.database.transaction(async (db) => {
      // All process replicas and users share the same provider limits. Lock the provider before counting.
      await db.execute(
        "SELECT pg_advisory_xact_lock(642818740, hashtext($1))",
        [execution.provider],
      );
      const at = new Date(execution.startedAt);
      const day = at.toISOString().slice(0, 10) + "T00:00:00.000Z";
      const month = at.toISOString().slice(0, 7) + "-01T00:00:00.000Z";
      const quota = quotaRow.parse(
        await db.row(
          "SELECT count(*) FILTER(WHERE started_at >= $2::timestamptz) AS daily,count(*) FILTER(WHERE started_at >= $3::timestamptz) AS monthly,max(started_at) AS latest FROM research_tool_executions WHERE provider=$1 AND reserved",
          [execution.provider, day, month],
        ),
      );
      const reason = !capability.enabled
        ? "disabled"
        : quota.daily >= capability.dailyLimit ||
            quota.monthly >= capability.monthlyLimit
          ? "quota"
          : quota.latest &&
              at.getTime() - quota.latest.getTime() <
                capability.minimumIntervalMs
            ? "rate-limit"
            : undefined;
      return insert(
        db,
        reason
          ? {
              ...execution,
              status: "deferred",
              reason,
              finishedAt: execution.startedAt,
              reserved: false,
            }
          : execution,
      );
    });
  }
  async finish(execution: ToolExecution) {
    const count = await this.database.session.execute(
      "UPDATE research_tool_executions SET status=$1,definition=$2 WHERE id=$3 AND user_id=$4 AND provider=$5 AND status='reserved' AND reserved",
      [
        execution.status,
        JSON.stringify(execution),
        execution.id,
        execution.userId,
        execution.provider,
      ],
    );
    if (count !== 1) throw new Error("Research tool execution is not reserved");
  }
  async history(userId: string) {
    return executionRows.parse(
      await this.database.session.rows(
        "SELECT definition FROM research_tool_executions WHERE user_id=$1 ORDER BY started_at DESC,id LIMIT 100",
        [userId],
      ),
    );
  }
}
