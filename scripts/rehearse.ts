import { strict as assert } from "node:assert";
import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer, request } from "node:https";
import type { IncomingHttpHeaders } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import next from "next";
import { Pool } from "pg";
import sharp from "sharp";
import { migrate, pool } from "../lib/db";

// Only the rehearsal client trusts this short-lived, loopback-only certificate.
function credentials() {
  const dir = mkdtempSync(join(tmpdir(), "rove-local-"));
  try {
    const cert = join(dir, "loopback.crt"),
      key = join(dir, "loopback.key");
    execFileSync(
      "openssl",
      [
        "req",
        "-x509",
        "-newkey",
        "ec",
        "-pkeyopt",
        "ec_paramgen_curve:prime256v1",
        "-nodes",
        "-days",
        "1",
        "-subj",
        "/CN=127.0.0.1",
        "-addext",
        "subjectAltName=IP:127.0.0.1",
        "-out",
        cert,
        "-keyout",
        key,
      ],
      { stdio: "pipe" },
    );
    return { key: readFileSync(key), cert: readFileSync(cert) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const host = "127.0.0.1";
const port = 3320;
const origin = "https://" + host + ":" + port;
type Reply = { headers: IncomingHttpHeaders; bytes: Buffer };
async function exercise(cert: Buffer) {
  async function call(
    action: string,
    status: number,
    body?: object,
    headers: Record<string, string> = {},
  ) {
    const bytes =
      body === undefined ? undefined : Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body));
    const reply = await new Promise<Reply>((resolve, reject) => {
      const req = request(
        origin + "/api/v1/" + action,
        {
          method: bytes ? "POST" : "GET",
          ca: cert,
          agent: false,
          headers: {
            ...(bytes && {
              "Content-Type": "application/json",
              "Content-Length": bytes.length,
              Origin: origin,
            }),
            ...headers,
          },
        },
        (response) => {
          const chunks: Buffer[] = [];
          response.on("data", (c) => chunks.push(c));
          response.on("error", reject);
          response.on("end", () => {
            if (response.statusCode !== status)
              return reject(
                new Error(action + " expected " + status + ", received " + response.statusCode),
              );
            resolve({ headers: response.headers, bytes: Buffer.concat(chunks) });
          });
        },
      );
      req.setTimeout(15000, () => req.destroy(new Error("Request timed out")));
      req.on("error", reject);
      req.end(bytes);
    });
    assert.ok(reply.headers["cache-control"]?.includes("no-store"), "Responses must be private");
    return reply;
  }
  const unpack = (reply: Reply) => JSON.parse(reply.bytes.toString());
  await call("workspace", 401);
  await call("demo", 404, {});
  const account = {
    company: "Sample desk",
    name: "Test owner",
    email: randomUUID() + "@example.test",
    password: randomUUID(),
    zone: "UTC",
  };
  const registration = await call("register", 200, account);
  const session = registration.headers["set-cookie"]?.[0];
  assert.ok(
    session &&
      /; Secure/i.test(session) &&
      /; HttpOnly/i.test(session) &&
      /; SameSite=Lax/i.test(session),
    "Check session cookie attributes",
  );
  const staff = { Cookie: session.split(";")[0] };
  const snapshot = await call("workspace", 200, undefined, staff);
  const initial = unpack(snapshot);
  const version = snapshot.headers["x-workspace-version"];
  assert.ok(typeof version === "string" && version.length > 0);
  const refresh = { ...staff, "X-Workspace-Version": version };
  const unchanged = await call("workspace", 204, undefined, refresh);
  assert.equal(unchanged.bytes.length, 0);
  assert.ok(Number(unchanged.headers["x-workspace-time"]) >= initial.asOf);
  assert.equal(initial.vehicles.length, 0);
  assert.equal(initial.actor.demo, false);
  assert.equal(initial.settings.guided, true);
  const auth = { ...staff, "X-Staff-Id": initial.actor.id };
  const post = async (action: string, body: object) =>
    unpack(await call(action, 200, body, { ...auth, "Idempotency-Key": randomUUID() }));
  const car = await post("vehicles", { model: "Sample", plate: "HTTPS-01", category: "Compact" });
  const booking = await post("bookings", {
    vehicleId: car.id,
    title: "Sample renter",
    phone: "",
    status: "confirmed",
    start: new Date(Date.now() - 60000).toISOString(),
    end: new Date(Date.now() + 3600000).toISOString(),
  });
  const grant = await post("share", { id: booking.id, revision: 1 });
  const original = await sharp({ create: { width: 160, height: 100, channels: 3, background: "navy" } })
    .png()
    .toBuffer();
  const photos: string[] = [];
  const confirmed = await call("workspace", 200, undefined, refresh);
  const beforeUpload = confirmed.headers["x-workspace-version"];
  assert.ok(typeof beforeUpload === "string" && beforeUpload !== version);
  for (const angle of ["front", "right", "back", "left"]) {
    const meta = {
      bookingId: booking.id,
      vehicleId: car.id,
      phase: "pickup",
      angle,
      previous: null,
      key: randomUUID(),
      revision: 1,
    };
    const photo = unpack(
      await call("photo", 200, original, {
        ...auth,
        "Content-Type": "application/octet-stream",
        "X-Upload": JSON.stringify(meta),
      }),
    );
    photos.push(photo.id);
  }
  const access = { token: grant.token, code: grant.code };
  const afterUpload = await call("workspace", 200, undefined, {
    ...staff,
    "X-Workspace-Version": beforeUpload,
  });
  assert.equal(unpack(afterUpload).bookings[0].photos.length, 4);
  const preview = { ...access, id: photos[0] };
  await call("trip-photo", 404, preview);
  await post("transition", {
    id: booking.id,
    revision: 1,
    action: "pickup",
    inspection: { photos, odometer: 15000, fuel: 100, notes: "", exception: "" },
  });
  const trip = unpack(await call("trip", 200, access));
  assert.equal(trip.booking.status, "out");
  assert.equal(trip.photos.length, 4);
  const image = await call("trip-photo", 200, preview);
  assert.equal(image.headers["content-type"], "image/jpeg");
  assert.equal((await sharp(image.bytes).metadata()).format, "jpeg");
  await post("unshare", { id: booking.id, revision: 2 });
  await call("trip", 403, access);
  await call("trip-photo", 403, preview);
  await call("logout", 200, {}, staff);
  await call("workspace", 401, undefined, refresh);
  console.log(
    "HTTPS rehearsal passed. Verified demo disabled, secure owner session, guided pickup, private previews, link revocation and sign-out.",
  );
}

async function run() {
  const url = new URL(process.env.DATABASE_URL!);
  if (url.hostname !== host || url.port !== "55432" || url.pathname !== "/rove")
    throw new Error("Use the local Compose database for this rehearsal.");
  const schema = "rehearsal_" + randomUUID().replaceAll("-", "");
  const tls = credentials();
  const admin = new Pool({ connectionString: url.toString() });
  await admin.query("CREATE SCHEMA " + schema);
  url.searchParams.set("options", "-c search_path=" + schema + ",public");
  process.env.DATABASE_URL = url.toString();
  process.env.SESSION_SECRET = randomBytes(32).toString("hex");
  process.env.APP_BASE_URL = origin;
  process.env.LOCAL_DEMO = "false";
  const app = next({ dev: false, hostname: host, port });
  const handle = app.getRequestHandler();
  const server = createServer(tls, (req, res) => handle(req, res));
  try {
    await migrate();
    await app.prepare();
    server.listen(port, host);
    await once(server, "listening");
    await exercise(tls.cert);
  } finally {
    server.close();
    await app.close();
    await pool().end();
    try {
      await admin.query("DROP SCHEMA " + schema + " CASCADE");
    } finally {
      await admin.end();
    }
  }
}

run().catch((error) => {
  console.error("Local HTTPS rehearsal failed.", error.message);
  process.exitCode = 1;
});
