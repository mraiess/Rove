import { Pool, type PoolClient } from "pg";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";

const globals = globalThis as typeof globalThis & { rovePool?: Pool };

export function pool() {
  if (!process.env.DATABASE_URL) throw new Error("Run npm run setup to configure PostgreSQL.");
  return (globals.rovePool ??= new Pool({ connectionString: process.env.DATABASE_URL, max: 10 }));
}

export async function transaction<T>(work: (client: PoolClient) => Promise<T>) {
  const client = await pool().connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function migrate() {
  await transaction(async (db) => {
    await db.query("SELECT pg_advisory_xact_lock(335912)");
    await db.query(
      "CREATE TABLE IF NOT EXISTS migrations (file text PRIMARY KEY, checksum text NOT NULL)",
    );
    for (const file of [
      "001.sql",
      "002.sql",
      "003.sql",
      "004.sql",
      "005.sql",
      "006.sql",
      "007.sql",
      "008.sql",
      "009.sql",
      "010.sql",
      "011.sql",
      "012.sql",
      "013.sql",
      "014.sql",
      "015.sql",
      "016.sql",
      "017.sql",
      "018.sql",
      "019.sql",
    ]) {
      const sql = await readFile("db/" + file, "utf8");
      const checksum = createHash("sha256").update(sql).digest("hex");
      const previous = (await db.query("SELECT checksum FROM migrations WHERE file=$1", [file]))
        .rows[0];
      if (previous) {
        if (previous.checksum !== checksum) throw new Error("Applied migration changed: " + file);
        continue;
      }
      await db.query(sql);
      await db.query("INSERT INTO migrations VALUES ($1,$2)", [file, checksum]);
    }
  });
}
