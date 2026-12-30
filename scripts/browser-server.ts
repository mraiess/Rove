import { randomUUID, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import next from "next";
import { Pool } from "pg";
import { migrate, pool } from "../lib/db";

async function start() {
  const schema = "browser_" + randomUUID().replaceAll("-", "");
  const url = new URL(process.env.DATABASE_URL!);
  const admin = new Pool({ connectionString: url.toString() });
  await admin.query("CREATE EXTENSION IF NOT EXISTS btree_gist");
  await admin.query("CREATE SCHEMA " + schema);
  url.searchParams.set("options", "-c search_path=" + schema + ",public");
  process.env.DATABASE_URL = url.toString();
  process.env.APP_BASE_URL = "http://127.0.0.1:3310";
  process.env.SESSION_SECRET = randomBytes(32).toString("hex");
  process.env.LOCAL_DEMO = "true";
  const app = next({ dev: false, hostname: "127.0.0.1", port: 3310 });
  const handle = app.getRequestHandler();
  const server = createServer((req, res) => handle(req, res));
  async function stop() {
    server.close();
    await app.close();
    await pool().end();
    await admin.query("DROP SCHEMA " + schema + " CASCADE");
    await admin.end();
    process.exit();
  }
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
  await migrate();
  await app.prepare();
  server.listen(3310, "127.0.0.1");
}
void start();
