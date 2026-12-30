import { existsSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";

if (!existsSync(".env")) {
  const password = randomBytes(24).toString("hex");
  writeFileSync(
    ".env",
    [
      "POSTGRES_PASSWORD=" + password,
      "DATABASE_URL=postgresql://rove:" + password + "@127.0.0.1:55432/rove",
      "SESSION_SECRET=" + randomBytes(32).toString("hex"),
      "APP_BASE_URL=http://127.0.0.1:3300",
      "LOCAL_DEMO=true",
      "",
    ].join("\n"),
    { mode: 0o600, flag: "wx" },
  );
}
execFileSync("docker", ["compose", "up", "-d", "--wait", "database"], { stdio: "inherit" });
execFileSync("npm", ["run", "migrate"], { stdio: "inherit" });
