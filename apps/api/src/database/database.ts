import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

const migrationsFolder = fileURLToPath(new URL("../../migrations", import.meta.url));

/** Any fixed number: it only has to differ from other advisory locks in this database. */
const MIGRATION_LOCK = 7_301;

export function connect(connectionString: string) {
  const pool = new pg.Pool({ connectionString });
  // Without a listener, a dropped idle connection would end the process.
  pool.on("error", (error) => console.error("Idle database connection failed:", error.message));
  // The same for one that drops while it is in use. The query fails as well, and that is handled.
  pool.on("connect", (client) => client.on("error", () => {}));
  const db = drizzle({ client: pool });
  // Drizzle never gives a connection back if it breaks before the transaction has begun. After a few
  // of those, everything would wait for ever, so taking and giving back is done here.
  db.transaction = async (run, config) => {
    const client = await pool.connect();
    let failed = true;
    try {
      const result = await drizzle({ client }).transaction(run, config);
      failed = false;
      return result;
    } finally {
      // It may be broken without anyone having noticed yet, so the next one gets a new connection.
      client.release(failed);
    }
  };
  return db;
}

export type Database = ReturnType<typeof connect>;
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

export async function migrateDatabase(connectionString: string) {
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    await client.query("select pg_advisory_lock($1)", [MIGRATION_LOCK]);
    const db = drizzle({ client });
    await migrate(db, { migrationsFolder });
    await client.query(
      "insert into feed_state select gen_random_uuid() where not exists (select from feed_state)",
    );
  } finally {
    await client.end();
  }
}

export function databaseUrl() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return url;
}
