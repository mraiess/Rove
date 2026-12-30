import type { PoolClient } from "pg";
import { randomBytes } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";
import { z } from "zod";
import { email, digest, Problem } from "./desk";
import type { Actor } from "./types";
import { pool } from "./db";
import { demo } from "./demo";
import { IANAZone } from "luxon";

const password = z.string().min(10).max(128);
const credentials = z.object({ email, password });
const registration = credentials.extend({ name: z.string().trim().min(1).max(64) });

export function localDemo() {
  return (
    process.env.LOCAL_DEMO === "true" &&
    ["127.0.0.1", "localhost"].includes(new URL(process.env.APP_BASE_URL!).hostname)
  );
}

export async function limitLogin(input: unknown, recovery = false) {
  const data = credentials.parse(input);
  await limitAttempts(recovery ? "recover:" + digest(data.email) : data.email);
}

export async function limitRegistration(input: unknown, action: "join" | "register") {
  const { email } = registration.parse(input);
  await limitAttempts(action + ":" + digest(email));
}

export async function limitAccount(session?: string) {
  if (!session) throw new Problem(401, "Sign in to continue.");
  await limitAttempts("account:" + digest(session));
}

// The rate counter commits even when the credential check rolls back.
async function limitAttempts(key: string) {
  const attempts = await pool().query(
    `INSERT INTO login_attempts (email,attempts) VALUES ($1,1)
    ON CONFLICT (email) DO UPDATE SET
      attempts=CASE WHEN login_attempts.since < now()-interval '10 minutes' THEN 1 ELSE login_attempts.attempts+1 END,
      since=CASE WHEN login_attempts.since < now()-interval '10 minutes' THEN now() ELSE login_attempts.since END
    RETURNING attempts`,
    [key],
  );
  if (attempts.rows[0].attempts > 10) throw new Problem(429, "Try again in 10 minutes.");
}

async function login(db: PoolClient, input: unknown) {
  const data = credentials.parse(input);
  const staff = (
    await db.query("SELECT id,password_hash FROM staff WHERE email=$1 AND NOT disabled FOR SHARE", [
      data.email,
    ])
  ).rows[0];
  if (!staff || !(await verify(staff.password_hash, data.password))) {
    throw new Problem(401, "Check your email and password.");
  }
  await db.query("DELETE FROM login_attempts WHERE email=$1", [data.email]);
  return staff.id as string;
}

async function register(db: PoolClient, action: string, input: unknown) {
  const data = registration.parse(input);
  let agency: string;
  const role = action === "join" ? "employee" : "owner";
  if (role === "employee") {
    const { token } = z.object({ token: z.string().length(64) }).parse(input);
    const invite = (
      await db.query(
        `DELETE FROM invites WHERE email=$1 AND token_hash=$2
      AND expires_at>now() RETURNING agency_id`,
        [data.email, digest(token)],
      )
    ).rows[0];
    if (!invite) throw new Problem(422, "Check your invitation, email and expiry date.");
    agency = invite.agency_id;
  } else {
    const { company, zone } = z
      .object({
        company: z.string().trim().min(1).max(80),
        zone: z
          .string()
          .max(80)
          .refine((name) => IANAZone.isValidZone(name)),
      })
      .parse(input);
    agency = (
      await db.query("INSERT INTO agencies(name,zone,guided) VALUES ($1,$2,true) RETURNING id", [
        company,
        zone,
      ])
    ).rows[0].id;
  }
  const account = (
    await db.query(
      `INSERT INTO staff(agency_id,name,email,password_hash,role) VALUES ($1,$2,$3,$4,$5)
    ON CONFLICT (email) DO NOTHING RETURNING id`,
      [agency, data.name, data.email, await hash(data.password), role],
    )
  ).rows[0];
  if (!account) throw new Problem(409, "This email is already registered.");
  await db.query("INSERT INTO activity(agency_id,actor_id,action,target) VALUES ($1,$2,$3,$2)", [
    agency,
    account.id,
    action,
  ]);
  return account.id as string;
}

export async function authenticate(
  db: PoolClient,
  action: string,
  input: unknown,
  language: "en" | "fr" = "en",
) {
  let id: string;
  if (action === "demo" && localDemo()) id = await demo(db, language);
  else if (action === "login") id = await login(db, input);
  else if (action === "recover") id = await recover(db, input);
  else if (action === "register" || action === "join") id = await register(db, action, input);
  else throw new Problem(404, "Unavailable.");
  return (await db.query("INSERT INTO sessions(staff_id) VALUES ($1) RETURNING id", [id])).rows[0]
    .id as string;
}

export async function identify(db: PoolClient, session?: string): Promise<Actor> {
  const actor =
    session &&
    (
      await db.query(
        `SELECT s.id,s.name,s.role,a.id AS agency,a.name AS company,a.zone,a.demo,
          s.password_hash IS NOT NULL AS "hasPassword",s.recovery_created AS "recoveryCreated"
    FROM staff s JOIN sessions t ON t.staff_id=s.id JOIN agencies a ON a.id=s.agency_id
    WHERE t.id=$1 AND t.expires_at>now() AND NOT s.disabled FOR SHARE OF s,t`,
        [session],
      )
    ).rows[0];
  if (!actor) throw new Problem(401, "Sign in to continue.");
  return actor;
}

const accountInput = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("change-password"), current: password, password }),
  z.object({ operation: z.enum(["new-code", "revoke-code", "sign-out-others"]), current: password }),
]);

async function logAccount(db: PoolClient, agency: string, id: string, action: string) {
  await db.query("INSERT INTO activity(agency_id,actor_id,action,target) VALUES($1,$2,$3,$2)", [
    agency,
    id,
    action,
  ]);
}

// Keep passwords and codes completely outside command fingerprints and replay responses.
export async function manageAccount(
  db: PoolClient,
  session: string | undefined,
  expected: string | null,
  input: unknown,
) {
  if (!session) throw new Problem(401, "Sign in to continue.");
  const data = accountInput.parse(input);
  // Lock the staff row before taking any session lock. Recheck the session
  // after waiting for a concurrent recovery or staff revocation to finish.
  const row = (
    await db.query(
      `SELECT s.id,s.password_hash FROM staff s JOIN sessions t ON t.staff_id=s.id
       WHERE t.id=$1 AND t.expires_at>now() AND NOT s.disabled FOR UPDATE OF s`,
      [session],
    )
  ).rows[0];
  const actor = await identify(db, session);
  if (!row || row.id !== actor.id || actor.id !== expected)
    throw new Problem(409, "Your account changed. Reload your workspace.");
  if (!row.password_hash || !(await verify(row.password_hash, data.current)))
    throw new Problem(403, "Check your current password.");
  const identity = [actor.agency, actor.id];
  let code: string | undefined;
  let replacement: string | undefined;
  if (data.operation === "new-code") {
    const secret = randomBytes(20).toString("hex").toUpperCase();
    code = secret.match(/.{5}/g)!.join("-");
    await db.query(
      "UPDATE staff SET recovery_hash=$3,recovery_created=clock_timestamp() WHERE agency_id=$1 AND id=$2",
      [...identity, digest(secret)],
    );
  } else if (data.operation === "revoke-code") {
    await db.query(
      "UPDATE staff SET recovery_hash=NULL,recovery_created=NULL WHERE agency_id=$1 AND id=$2",
      identity,
    );
  } else if (data.operation === "sign-out-others") {
    await db.query("DELETE FROM sessions WHERE staff_id=$1 AND id<>$2", [actor.id, session]);
  } else if (data.operation === "change-password") {
    if (data.password === data.current) throw new Problem(422, "Choose a different password.");
    await replacePassword(db, actor.agency, actor.id, data.password);
    replacement = (
      await db.query("INSERT INTO sessions(staff_id) VALUES($1) RETURNING id", [actor.id])
    ).rows[0].id;
  }
  await logAccount(db, actor.agency, actor.id, data.operation);
  await db.query("DELETE FROM login_attempts WHERE email=$1", ["account:" + digest(session)]);
  return { code, replacement };
}

async function replacePassword(db: PoolClient, agency: string, id: string, value: string) {
  await db.query(
    `UPDATE staff SET password_hash=$3,recovery_hash=NULL,recovery_created=NULL
      WHERE agency_id=$1 AND id=$2`,
    [agency, id, await hash(value)],
  );
  await db.query("DELETE FROM sessions WHERE staff_id=$1", [id]);
}

async function recover(db: PoolClient, input: unknown) {
  const data = credentials.extend({ code: z.string().min(1).max(80) }).parse(input);
  const secret = data.code.replace(/[\s-]/g, "").toUpperCase();
  const invalid = new Problem(401, "Check your email and recovery code.");
  if (!/^[A-F0-9]{40}$/.test(secret)) throw invalid;
  const row = (
    await db.query(
      `SELECT agency_id,id FROM staff WHERE email=$1 AND recovery_hash=$2 AND NOT disabled FOR UPDATE`,
      [data.email, digest(secret)],
    )
  ).rows[0];
  if (!row) throw invalid;
  await replacePassword(db, row.agency_id, row.id, data.password);
  await logAccount(db, row.agency_id, row.id, "recover");
  await db.query("DELETE FROM login_attempts WHERE email=ANY($1::text[])", [
    [data.email, "recover:" + digest(data.email)],
  ]);
  return row.id as string;
}
