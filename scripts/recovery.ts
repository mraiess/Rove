import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, openSync, closeSync, renameSync, unlinkSync, existsSync } from "node:fs";
import { strict as assert } from "node:assert";
import sharp from "sharp";
import { Pool } from "pg";
import { migrate, pool, transaction } from "../lib/db";
import { demo } from "../lib/demo";
import { readVehiclePhoto } from "../lib/vehicle-photos";
import { upload, readPhoto } from "../lib/evidence";
import { execute, workspace } from "../lib/desk";
import { identify } from "../lib/auth";

const compose = ["compose", "exec", "-T", "database"];
function dump(name: string, filename: string) {
  const path = filename + ".partial";
  const output = openSync(path, "wx", 0o600);
  try {
    execFileSync("docker", [...compose, "pg_dump", "-U", "rove", "-Fc", name], {
      stdio: ["ignore", output, "inherit"],
    });
    renameSync(path, filename);
  } finally {
    closeSync(output);
    if (existsSync(path)) unlinkSync(path);
  }
}

async function verify() {
  const suffix = randomUUID().replaceAll("-", "");
  const source = "sample_" + suffix;
  const copy = "restore_" + suffix;
  const archive = "backups/" + source + ".dump";
  const url = new URL(process.env.DATABASE_URL!);
  if (url.hostname !== "127.0.0.1" || url.port !== "55432" || url.pathname !== "/rove")
    throw new Error("Use the local Compose database for the drill.");
  const temporary: string[] = [];
  let restored: Pool | undefined;
  try {
    for (const db of [source, copy]) {
      execFileSync("docker", [...compose, "createdb", "-U", "rove", db]);
      temporary.push(db);
    }
    url.pathname = "/" + source;
    process.env.DATABASE_URL = url.toString();
    await migrate();
    const sample = await transaction(async (db) => {
      const staff = await demo(db);
      const session = (
        await db.query("INSERT INTO sessions(staff_id) VALUES ($1) RETURNING id", [staff])
      ).rows[0].id;
      const owner = await identify(db, session);
      const records = await workspace(db, owner);
      const rental = records.bookings.find((b) => b.status === "out")!;
      const bytes = await sharp({
        create: { width: 180, height: 90, channels: 3, background: "green" },
      })
        .jpeg()
        .toBuffer();
      await execute(
        db,
        owner,
        "vehicle-photo",
        { vehicleId: rental.vehicleId, previous: null, action: "replace" },
        randomUUID(),
        bytes,
      );
      const fleetId = (await workspace(db, owner)).vehicles.find(
        (v) => v.id === rental.vehicleId,
      )!.photoId!;
      const photo = await upload(
        db,
        owner,
        {
          bookingId: rental.id,
          vehicleId: rental.vehicleId,
          phase: "return",
          angle: "back",
          key: randomUUID(),
          previous: null,
          revision: rental.revision,
        },
        bytes,
      );
      await execute(
        db,
        owner,
        "transition",
        {
          id: rental.id,
          revision: rental.revision,
          action: "return",
          inspection: {
            odometer: 38000,
            fuel: 70,
            notes: "Sample return",
            exception: "Sample drill",
            photos: [photo.id],
          },
        },
        randomUUID(),
      );
      const outsider = await demo(db);
      const second = (await db.query("SELECT agency_id FROM staff WHERE id=$1", [outsider])).rows[0]
        .agency_id;
      return {
        records: await workspace(db, owner),
        session,
        second,
        fleetId,
        fleetPhoto: await readVehiclePhoto(db, owner.agency, fleetId),
        fleetThumb: await readVehiclePhoto(db, owner.agency, fleetId, true),
        photo: photo.id,
        preview: await readPhoto(db, owner.agency, photo.id),
      };
    });
    dump(source, archive);
    const input = openSync(archive, "r");
    try {
      execFileSync(
        "docker",
        [...compose, "pg_restore", "--exit-on-error", "-U", "rove", "-d", copy],
        {
          stdio: [input, "ignore", "inherit"],
        },
      );
    } finally {
      closeSync(input);
    }
    url.pathname = "/" + copy;
    restored = new Pool({ connectionString: url.toString() });
    const db = await restored.connect();
    try {
      const owner = await identify(db, sample.session);
      const records = await workspace(db, owner);
      assert.deepEqual(records.bookings, sample.records.bookings);
      assert.deepEqual(records.vehicles, sample.records.vehicles);
      assert.deepEqual(await readVehiclePhoto(db, owner.agency, sample.fleetId), sample.fleetPhoto);
      assert.deepEqual(
        await readVehiclePhoto(db, owner.agency, sample.fleetId, true),
        sample.fleetThumb,
      );
      await assert.rejects(readVehiclePhoto(db, sample.second, sample.fleetId), { status: 404 });
      assert.deepEqual(await readPhoto(db, owner.agency, sample.photo), sample.preview);
      await assert.rejects(readPhoto(db, sample.second, sample.photo), { status: 404 });
      console.log(
        "Restored two synthetic agencies. Bookings, vehicles, ledger, inspections, fleet photos, thumbnails and tenant isolation verified.",
      );
    } finally {
      db.release();
    }
  } finally {
    await restored?.end();
    await pool().end();
    for (const db of temporary) execFileSync("docker", [...compose, "dropdb", "-U", "rove", db]);
    if (existsSync(archive)) unlinkSync(archive);
  }
}

mkdirSync("backups", { mode: 0o700, recursive: true });
if (process.argv[2] === "drill") {
  void verify();
} else if (process.argv[2] === "backup") {
  const path = "backups/rove-" + new Date().toISOString().replaceAll(":", "-") + ".dump";
  dump("rove", path);
  console.log("Local PostgreSQL archive saved to " + path);
} else throw new Error("Choose backup or drill.");
