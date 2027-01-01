import { PostgresDatabase, importLegacySqlite } from "@baymax/persistence/postgres";

const [path] = process.argv.slice(2);
const connectionString = process.env.BAYMAX_DATABASE_URL;
if (!path || !connectionString) {
  throw new Error("Usage: BAYMAX_DATABASE_URL=<new empty database URL> npm run db:import -- <legacy SQLite path>");
}
const target = new PostgresDatabase(connectionString);
try {
  const counts = await importLegacySqlite(path, target);
  console.log("Legacy copy committed:", counts);
} finally {
  await target.close();
}
