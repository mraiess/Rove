import { strict as assert } from "node:assert";
import { randomUUID } from "node:crypto";
import { gzipSync } from "node:zlib";
import { Pool } from "pg";
import { migrate, pool, transaction } from "../lib/db";
import { historyPage, pageSize } from "../lib/records";
import { refreshWorkspace } from "../lib/refresh";
import { workspace, type Actor } from "../lib/desk";

const schema = "profile_" + randomUUID().replaceAll("-", "");
async function measure() {
  const url = new URL(process.env.DATABASE_URL!);
  if (url.hostname !== "127.0.0.1" || url.port !== "55432" || url.pathname !== "/rove")
    throw new Error("Use the local Compose database for this exercise.");
  const admin = new Pool({ connectionString: url.toString() });
  await admin.query("CREATE SCHEMA " + schema);
  try {
    url.searchParams.set("options", "-c search_path=" + schema + ",public");
    process.env.DATABASE_URL = url.toString();
    await migrate();
    const owner = await transaction(async (db) => {
      const agency = (
        await db.query("INSERT INTO agencies(name,zone) VALUES('Sample','UTC') RETURNING id")
      ).rows[0].id;
      const id = (
        await db.query(
          "INSERT INTO staff(agency_id,name,role) VALUES($1,'Staff','owner') RETURNING id",
          [agency],
        )
      ).rows[0].id;
      const actor: Actor = {
        id,
        agency,
        company: "Sample",
        name: "Staff",
        zone: "UTC",
        role: "owner",
        demo: false,
      };
      await db.query(
        `INSERT INTO vehicles(agency_id,model,plate,category) SELECT $1,'Sample','CAR-'||i,'Compact' FROM generate_series(1,25) i`,
        [agency],
      );
      await db.query(
        `INSERT INTO bookings (agency_id,vehicle_id,title,phone,status,starts_at,ends_at,returned_at,terms)
        SELECT v.agency_id,v.id,'Example '||n,'','returned',now()-n*interval '7 days',now()-n*interval '7 days'+interval '3 days',now()-n*interval '7 days'+interval '3 days',
        '{"currency":"MAD","rental":150000,"advance":0,"deposit":100000,"conditions":"Return with the same fuel level."}'::jsonb
        FROM vehicles v CROSS JOIN generate_series(1,144) n WHERE v.agency_id=$1`,
        [agency],
      );
      await db.query(
        `INSERT INTO ledger(agency_id,booking_id,actor_id,revision,kind,amount,method,note)
        SELECT b.agency_id,b.id,$2,e.revision,e.kind,e.amount,'cash','Sample' FROM bookings b
        CROSS JOIN (VALUES (2,'collect',100000),(3,'rental',150000),(4,'refund',100000)) AS e(revision,kind,amount)
        WHERE b.agency_id=$1`,
        [agency, id],
      );
      await db.query("UPDATE bookings SET revision=4 WHERE agency_id=$1", [agency]);
      return actor;
    });
    await pool().query("ANALYZE bookings,ledger,agreements,vehicles");
    const session = (
      await pool().query("INSERT INTO sessions(staff_id) VALUES($1) RETURNING id", [owner.id])
    ).rows[0].id;
    const read = () => transaction((db) => workspace(db, owner, "export"));
    const result = await read();
    assert.equal(result.bookings.length, 3600);
    const body = JSON.stringify(result);
    console.log(
      "Sample with 25 cars, 3,600 closed bookings and 10,800 postings. Full JSON bytes",
      Buffer.byteLength(body),
      "gzip bytes",
      gzipSync(body).length,
    );
    const median = async (fn: () => Promise<unknown>, n: number) => {
      const times: number[] = [];
      for (let i = 0; i < n; i++) {
        const start = performance.now();
        await fn();
        times.push(performance.now() - start);
      }
      return times.sort((a, b) => a - b)[Math.floor(times.length / 2)].toFixed(1);
    };
    console.log("Unbounded agency read median (ms)", await median(read, 5));
    const desk = () => refreshWorkspace(session, null);
    const { data } = await desk();
    assert.equal(data?.bookings.length, pageSize);
    assert.ok(data?.historyBefore);
    const snapshot = JSON.stringify(data);
    console.log("Desk JSON bytes", Buffer.byteLength(snapshot), "gzip bytes", gzipSync(snapshot).length);
    console.log("Desk read median (ms)", await median(desk, 9));
    const older = () =>
      transaction((db) => historyPage(db, owner, { before: data.historyBefore, query: "Example 73" }));
    const page = await older();
    assert.equal(page.bookings.length, pageSize);
    assert.ok(page.bookings.every((b) => b.title === "Example 73"));
    assert.ok(page.before);
    console.log("Earlier bookings search median (ms)", await median(older, 9));
    const desks = () => Promise.all(Array.from({ length: 4 }, desk));
    console.log("Four simultaneous desk reads median (ms)", await median(desks, 9));
    const { version } = await refreshWorkspace(session, null);
    assert.ok(version);
    const poll = async () => assert.equal((await refreshWorkspace(session, version)).data, null);
    console.log("Unchanged authorized refresh median (ms)", await median(poll, 25));
  } finally {
    await pool().end();
    await admin.query("DROP SCHEMA " + schema + " CASCADE");
    await admin.end();
  }
}
void measure();
