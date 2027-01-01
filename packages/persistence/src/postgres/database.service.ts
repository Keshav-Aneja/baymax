import { Pool, type PoolClient } from "pg";

type SqlValue = string | number | boolean | null;
export interface PgSession {
  rows(sql: string, values?: readonly SqlValue[]): Promise<unknown[]>;
  row(
    sql: string,
    values?: readonly SqlValue[],
  ): Promise<Record<string, unknown> | undefined>;
  execute(sql: string, values?: readonly SqlValue[]): Promise<number>;
}

function session(client: Pool | PoolClient): PgSession {
  return {
    async rows(sql, values = []) {
      const result = await client.query<Record<string, unknown>>(sql, [
        ...values,
      ]);
      return result.rows;
    },
    async row(sql, values = []) {
      const result = await client.query<Record<string, unknown>>(sql, [
        ...values,
      ]);
      return result.rows[0];
    },
    async execute(sql, values = []) {
      const result = await client.query(sql, [...values]);
      return result.rowCount ?? 0;
    },
  };
}

export class PostgresDatabase {
  private readonly pool: Pool;
  readonly session: PgSession;

  constructor(connectionString: string) {
    this.pool = new Pool({
      connectionString,
      max: 10,
      connectionTimeoutMillis: 5_000,
      statement_timeout: 15_000,
      idle_in_transaction_session_timeout: 15_000,
    });
    this.pool.on("error", () =>
      process.stderr.write(
        "PostgreSQL idle connection lost; pool will replace it.\n",
      ),
    );
    this.session = session(this.pool);
  }

  async transaction<A>(
    work: (transaction: PgSession) => Promise<A>,
  ): Promise<A> {
    const client = await this.pool.connect();
    let destroy = false;
    try {
      await client.query("BEGIN");
      const result = await work(session(client));
      await client.query("COMMIT");
      return result;
    } catch (cause) {
      try {
        await client.query("ROLLBACK");
      } catch {
        destroy = true;
      }
      throw cause;
    } finally {
      client.release(destroy);
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}
