import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, test } from "vitest";
import { Pool } from "pg";
import { migrate, pool, transaction } from "../lib/db";
import { execute, workspace, type Actor } from "../lib/desk";

const schema = "test_" + randomUUID().replaceAll("-", "");
const admin = new Pool({ connectionString: process.env.DATABASE_URL });
let owner: Actor, first: Actor, second: Actor, outsider: Actor;
let vehicleId: string;
const booking = () => ({
  title: "Test driver",
  phone: "",
  vehicleId,
  status: "confirmed",
  start: "2037-01-01T12:00:00Z",
  end: "2037-01-02T12:00:00Z",
});
const run = (actor: Actor, action: string, data: object, key = randomUUID()) =>
  transaction((db) => execute(db, actor, action, data, key));

beforeAll(async () => {
  if (!process.env.DATABASE_URL) throw new Error("Run npm run setup before testing");
  await admin.query("CREATE EXTENSION IF NOT EXISTS btree_gist");
  await admin.query("CREATE SCHEMA " + schema);
  const url = new URL(process.env.DATABASE_URL);
  url.searchParams.set("options", "-c search_path=" + schema + ",public");
  process.env.DATABASE_URL = url.toString();
  await migrate();
  await migrate();
  const agencies = await pool().query(
    "INSERT INTO agencies (name,zone) VALUES ('One','UTC'),('Two','UTC') RETURNING id",
  );
  async function person(index: number, role: string) {
    const agency = agencies.rows[index].id;
    const staff = await pool().query(
      "INSERT INTO staff (agency_id,name,role) VALUES ($1,'Alex',$2) RETURNING id",
      [agency, role],
    );
    return {
      id: staff.rows[0].id,
      agency,
      role,
      name: "Alex",
      zone: "UTC",
      company: "Test",
      demo: false,
    } as Actor;
  }
  owner = await person(0, "owner");
  first = await person(0, "employee");
  second = await person(0, "employee");
  outsider = await person(1, "owner");
  const result = await run(owner, "vehicles", {
    model: "Clio",
    plate: "AB 123",
    category: "Compact",
  });
  vehicleId = result.id!;
});

afterAll(async () => {
  await pool().end();
  await admin.query("DROP SCHEMA " + schema + " CASCADE");
  await admin.end();
});

test("two employees race for one car. Only one reservation and audit event commit", async () => {
  const attempts = await Promise.allSettled([
    run(first, "bookings", booking()),
    run(second, "bookings", booking()),
  ]);
  expect(attempts.filter((a) => a.status === "fulfilled")).toHaveLength(1);
  expect(attempts.find((a) => a.status === "rejected")).toMatchObject({ reason: { status: 409 } });
  const audit = await pool().query("SELECT * FROM activity WHERE action='bookings'");
  expect(audit.rowCount).toBe(1);
});

test("an adjacent reservation succeeds once across simultaneous retries and rejects stale edits", async () => {
  const request = { ...booking(), start: booking().end, end: "2037-01-03T12:00:00Z" };
  const key = randomUUID();
  const results = await Promise.all([
    run(first, "bookings", request, key),
    run(first, "bookings", request, key),
  ]);
  expect(results[0].id).toBe(results[1].id);
  await expect(run(first, "bookings", { ...request, title: "Changed" }, key)).rejects.toMatchObject({
    status: 409,
  });
  const edit = { id: results[0].id, revision: 1, action: "cancel" };
  await run(second, "transition", edit);
  await expect(run(first, "transition", edit)).rejects.toMatchObject({ status: 409 });
  await run(first, "bookings", request);
});

test("foreign IDs and employee administration are rejected", async () => {
  await expect(run(outsider, "bookings", booking())).rejects.toMatchObject({ status: 404 });
  await expect(
    run(first, "vehicles", { model: "SUV", plate: "AB 123", category: "SUV" }),
  ).rejects.toMatchObject({ status: 403 });
  const data = await transaction((db) => workspace(db, outsider));
  expect(data.vehicles).toEqual([]);
  expect(data.bookings).toEqual([]);
});

test("holds expire under the vehicle transaction and maintenance blocks both staff and owners", async () => {
  const period = { ...booking(), start: "2037-02-01T12:00:00Z", end: "2037-02-02T12:00:00Z" };
  const hold = await run(first, "bookings", { ...period, status: "hold" });
  const block = { ...period, status: "maintenance", title: "Service" };
  await expect(run(second, "bookings", block)).rejects.toMatchObject({ status: 403 });
  await expect(run(owner, "bookings", block)).rejects.toMatchObject({ status: 409 });
  await pool().query("UPDATE bookings SET expires_at=now()-interval '1 minute' WHERE id=$1", [
    hold.id,
  ]);
  const service = await run(owner, "bookings", block);
  await expect(run(first, "bookings", period)).rejects.toMatchObject({ status: 409 });
  await expect(
    run(second, "transition", { id: service.id, revision: 1, action: "cancel" }),
  ).rejects.toMatchObject({ status: 403 });
  await expect(
    run(first, "transition", { id: hold.id, revision: 1, action: "confirm" }),
  ).rejects.toMatchObject({ status: 409 });
});

test("late cars block pickup, then need clearance linked to the latest return", async () => {
  const now = Date.now();
  const start = new Date(now - 60000).toISOString();
  const end = new Date(now + 3600000).toISOString();
  const period = { ...booking(), start, end };
  const a = await run(first, "bookings", period);
  await run(first, "transition", { id: a.id, revision: 1, action: "pickup" });
  await pool().query(
    `UPDATE bookings SET revision=revision+1,starts_at=now()-interval '1 day',ends_at=now()-interval '10 minutes'
    WHERE id=$1`,
    [a.id],
  );
  await expect(run(second, "bookings", period)).rejects.toMatchObject({ status: 409 });
  await run(second, "transition", { id: a.id, revision: 3, action: "return" });
  await expect(run(first, "bookings", period)).rejects.toMatchObject({ status: 409 });
  await run(first, "clearance", { id: vehicleId, revision: 1 });
  const b = await run(second, "bookings", period);
  await run(first, "transition", { id: b.id, revision: 1, action: "pickup" });
  await run(first, "transition", { id: b.id, revision: 2, action: "return" });
  await expect(run(second, "clearance", { id: vehicleId, revision: 1 })).rejects.toMatchObject({
    status: 409,
  });
  await run(first, "clearance", { id: vehicleId, revision: 2 });
});

const terms = {
  currency: "MAD",
  rental: 108000,
  advance: 30000,
  deposit: 150000,
  conditions: "Return full. Office pickup.",
};
const quote = () => ({
  ...booking(),
  start: "2037-05-01T10:00:00Z",
  end: "2037-05-04T10:00:00Z",
  status: "quote",
  terms,
});

test("quote revisions preserve terms and acceptance checks current availability", async () => {
  const a = await run(first, "bookings", quote());
  const b = await run(second, "bookings", quote());
  const changes = { ...quote(), id: a.id, revision: 1, terms: { ...terms, rental: 123000 } };
  await run(first, "reschedule", changes);
  await expect(
    run(first, "transition", { id: a.id, revision: 1, action: "confirm" }),
  ).rejects.toMatchObject({ status: 409 });
  await run(first, "transition", { id: a.id, revision: 2, action: "confirm" });
  await expect(
    run(second, "transition", { id: b.id, revision: 1, action: "confirm" }),
  ).rejects.toMatchObject({ status: 409 });
  const revisions = await pool().query(
    "SELECT terms FROM agreements WHERE booking_id=$1 ORDER BY revision",
    [a.id],
  );
  expect(revisions.rows.map((r) => r.terms.rental)).toEqual([108000, 123000, 123000]);
});

test("advances, concurrent settlement, owner review, corrections and retries balance exactly", async () => {
  const { id } = await run(first, "bookings", {
    ...booking(),
    terms,
    start: "2038-06-01T00:00:00Z",
    end: "2038-06-03T00:00:00Z",
  });
  const entry = (kind: string, amount: number, revision: number) => ({
    id,
    revision,
    kind,
    amount,
    method: "cash",
    note: "Sample receipt",
  });
  await run(first, "money", entry("rental", 30000, 1));
  await expect(run(first, "money", entry("rental", 78001, 2))).rejects.toMatchObject({ status: 409 });
  const key = randomUUID();
  const payments = await Promise.all([
    run(first, "money", entry("collect", 150000, 2), key),
    run(first, "money", entry("collect", 150000, 2), key),
  ]);
  expect(payments[0]).toEqual(payments[1]);
  const results = await Promise.allSettled([
    run(first, "money", entry("refund", 120000, 3)),
    run(second, "money", entry("refund", 120000, 3)),
  ]);
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  await run(second, "money", entry("review", 30000, 4));
  await expect(run(first, "money", entry("refund", 1, 5))).rejects.toMatchObject({ status: 409 });
  const state = async () =>
    (await transaction((db) => workspace(db, owner))).bookings.find((b) => b.id === id)!;
  const review = (await state()).ledger.find((e) => e.kind === "review")!;
  const decision = {
    id,
    revision: 5,
    kind: "approve",
    target: review.id,
    note: "Agreed damage amount",
  };
  await expect(run(first, "money", decision)).rejects.toMatchObject({ status: 403 });
  await expect(run(outsider, "money", decision)).rejects.toMatchObject({ status: 404 });
  await run(owner, "money", decision);
  const { balances } = await import("../lib/money");
  const settled = await state();
  expect(balances(settled.ledger)).toMatchObject({
    held: 0,
    pending: 0,
    retained: 30000,
    refunded: 120000,
    rental: 30000,
  });
  const reversal = {
    id,
    revision: 6,
    kind: "reverse",
    target: settled.ledger.find((e) => e.kind === "approve")!.id,
    note: "Corrected report",
  };
  await run(owner, "money", reversal);
  expect(balances((await state()).ledger)).toMatchObject({ held: 30000, pending: 0, retained: 0 });
  await expect(run(owner, "money", { ...reversal, revision: 7 })).rejects.toMatchObject({
    status: 409,
  });
});

test("a revocable customer link exposes one rental and rejects stale acceptance and duplicate requests", async () => {
  const { customer } = await import("../lib/trips");
  const request = { ...quote(), start: "2039-08-01T09:00:00Z", end: "2039-08-03T09:00:00Z" };
  const { id } = await run(first, "bookings", request);
  const grant = await run(first, "share", { id, revision: 1 });
  const access = { token: grant.token, code: grant.code };
  const visit = (input: object = {}) => transaction((db) => customer(db, { ...access, ...input }));
  await expect(visit({ code: "XXXXXXXX" })).rejects.toMatchObject({ status: 403 });
  await expect(run(outsider, "share", { id, revision: 1 })).rejects.toMatchObject({ status: 404 });
  const page = await visit();
  expect(page.booking.status).toBe("quote");
  expect(page.booking).not.toHaveProperty("phone");
  await run(first, "reschedule", { ...request, id, revision: 1, terms: { ...terms, rental: 98700 } });
  await expect(visit({ action: "accept", revision: 1 })).rejects.toMatchObject({ status: 409 });
  expect((await visit({ action: "accept", revision: 2 })).booking.status).toBe("confirmed");
  const message = { action: "request", key: randomUUID(), message: "Please extend by one hour." };
  await visit(message);
  const trip = await visit(message);
  expect(trip.requests).toHaveLength(1);
  await run(second, "reply", {
    id,
    revision: 3,
    requestId: trip.requests[0].id,
    answer: "Please call the desk.",
  });
  expect((await visit()).requests[0].answer).toBe("Please call the desk.");
  await run(owner, "unshare", { id, revision: 3 });
  await expect(visit()).rejects.toMatchObject({ status: 403 });
});

test("photos stay with their vehicle, survive an acknowledgement retry and freeze on inspection", async () => {
  const { upload, readPhoto } = await import("../lib/evidence");
  const { default: sharp } = await import("sharp");
  const image = await sharp({ create: { width: 120, height: 100, channels: 3, background: "navy" } })
    .png()
    .toBuffer();
  const now = Date.now();
  const { id } = await run(first, "bookings", {
    ...booking(),
    start: new Date(now - 10000).toISOString(),
    end: new Date(now + 3600000).toISOString(),
  });
  const slot = {
    bookingId: id,
    vehicleId,
    phase: "pickup",
    angle: "front",
    revision: 1,
    key: randomUUID(),
    previous: null,
  };
  const save = (actor: Actor, body = slot) => transaction((db) => upload(db, actor, body, image));
  const saved = await save(first);
  expect(await save(first)).toEqual(saved);
  await expect(save(second, { ...slot, key: randomUUID() })).rejects.toMatchObject({ status: 409 });
  await expect(save(outsider)).rejects.toMatchObject({ status: 404 });
  await expect(transaction((db) => readPhoto(db, outsider.agency, saved.id))).rejects.toMatchObject({
    status: 404,
  });
  await expect(run(first, "transition", { id, revision: 1, action: "pickup" })).rejects.toMatchObject(
    {
      status: 409,
    },
  );
  const inspection = {
    odometer: 13000,
    fuel: 50,
    notes: "No marks",
    exception: "Fixture only",
    photos: [saved.id],
  };
  await run(first, "transition", { id, revision: 1, action: "pickup", inspection });
  await expect(save(first, { ...slot, key: randomUUID() })).rejects.toMatchObject({ status: 409 });
  await expect(
    run(first, "transition", {
      id,
      revision: 2,
      action: "return",
      inspection: { ...inspection, photos: [], odometer: 12999 },
    }),
  ).rejects.toMatchObject({ status: 422 });
  await run(first, "transition", {
    id,
    revision: 2,
    action: "return",
    inspection: { ...inspection, photos: [], odometer: 13100 },
  });
  await run(first, "clearance", { id: vehicleId, revision: 3 });
});

test("a replacement and extension are atomic, keeping the trip, deposit and previous car's inspection", async () => {
  const now = Date.now();
  const a = await run(owner, "vehicles", { model: "First SUV", plate: "REPL-1", category: "SUV" });
  const b = await run(owner, "vehicles", { model: "Next SUV", plate: "REPL-2", category: "SUV" });
  const interval = {
    ...booking(),
    terms,
    start: new Date(now - 60000).toISOString(),
    end: new Date(now + 7200000).toISOString(),
  };
  const { id } = await run(first, "bookings", { ...interval, vehicleId: a.id });
  const conflict = await run(second, "bookings", { ...interval, vehicleId: b.id });
  await run(first, "money", {
    id,
    revision: 1,
    kind: "collect",
    amount: 150000,
    method: "card",
    note: "Receipt",
  });
  const inspection = { odometer: 20000, fuel: 90, photos: [], notes: "Clear", exception: "Testing" };
  await run(first, "transition", { id, revision: 2, action: "pickup", inspection });
  const swap = { id, revision: 3, action: "return", inspection, replacement: b.id };
  await expect(run(second, "transition", swap)).rejects.toMatchObject({ status: 409 });
  await run(second, "transition", { id: conflict.id, revision: 1, action: "cancel" });
  await run(second, "transition", swap);
  const state = await transaction((db) => workspace(db, owner));
  const changed = state.bookings.find((row) => row.id === id)!;
  expect(changed.previous).toHaveLength(1);
  expect(changed.previous[0].inspections).toHaveLength(2);
  expect(changed.vehicleId).toBe(b.id);
  expect(changed.ledger[0].amount).toBe(150000);
  expect(changed.inspections).toHaveLength(0);
  expect(state.vehicles.find((v) => v.id === a.id)?.needsClearance).toBe(true);
  await expect(run(first, "transition", { id, revision: 4, action: "pickup" })).rejects.toMatchObject(
    {
      status: 409,
    },
  );
  await run(first, "transition", {
    id,
    revision: 4,
    action: "pickup",
    inspection: { ...inspection, odometer: 300 },
  });
  const next = await run(second, "bookings", {
    ...interval,
    start: interval.end,
    end: new Date(now + 14400000).toISOString(),
    vehicleId: b.id,
  });
  const extension = { id, revision: 5, end: new Date(now + 10800000).toISOString(), extra: 2500 };
  await expect(run(first, "extend", extension)).rejects.toMatchObject({ status: 409 });
  await run(second, "transition", { id: next.id, revision: 1, action: "cancel" });
  await run(first, "extend", extension);
  const result = (await transaction((db) => workspace(db, owner))).bookings.find((r) => r.id === id)!;
  expect(result.terms?.rental).toBe(110500);
});

test("import review is isolated, detects overlaps and commits once with the opening balance", async () => {
  const { headings } = await import("../lib/transfers");
  const firstRow =
    "M-11,Sedan,Compact,First guest,,2040-05-01T11:00:00Z,2040-05-03T11:00:00Z,MAD,800,1500,420.15";
  const csv = headings + "\n" + firstRow;
  const bad = await run(owner, "import-preview", { csv: csv + "\n" + firstRow });
  expect(bad.review?.errors.join(" ")).toMatch(/overlap/i);
  const preview = await run(owner, "import-preview", { csv });
  expect(preview.review?.errors).toHaveLength(0);
  expect(preview.review?.rows[0].held).toBe(42015);
  await expect(run(first, "import", { csv })).rejects.toMatchObject({ status: 403 });
  await expect(run(owner, "import", { csv: csv + "\n" + firstRow })).rejects.toMatchObject({
    status: 422,
  });
  const batch = await run(owner, "import", { csv });
  expect((await run(owner, "import", { csv })).id).toBe(batch.id);
  const records = (await transaction((db) => workspace(db, owner))).bookings.filter(
    (b) => b.title === "First guest",
  );
  expect(records).toHaveLength(1);
  expect(records[0].ledger[0].amount).toBe(42015);
  expect((await transaction((db) => workspace(db, outsider))).bookings).toHaveLength(0);
  await expect(run(second, "export", {})).rejects.toMatchObject({ status: 403 });
  const file = await run(owner, "export", {});
  expect(file.archive?.bookings.some((b) => b.title === "First guest")).toBe(true);
});

test("the agency turnaround protects both sides of a reservation including offers, maintenance and imports", async () => {
  const { headings } = await import("../lib/transfers");
  const current = () => transaction((db) => workspace(db, owner));
  const settings = (await current()).settings;
  const changed = {
    ...settings,
    turnaround: 60,
    currency: "EUR",
    instructions: "Desk 2 by the station",
  };
  await expect(run(first, "settings", changed)).rejects.toMatchObject({ status: 403 });
  await run(owner, "settings", changed);
  await expect(run(owner, "settings", settings)).rejects.toMatchObject({ status: 409 });
  expect((await transaction((db) => workspace(db, outsider))).settings.turnaround).toBe(0);
  const input = { ...booking(), start: "2041-03-02T08:00:00Z", end: "2041-03-02T12:00:00Z" };
  await expect(
    run(second, "bookings", { ...input, settingsVersion: settings.version }),
  ).rejects.toMatchObject({ status: 409 });
  const { id } = await run(first, "bookings", input);
  const slot = (await current()).bookings.find((b) => b.id === id)!;
  expect(slot.turnaround).toBe(60);
  expect(slot.instructions).toEqual(changed.instructions);
  expect(slot.blockedUntil).toEqual(new Date("2041-03-02T13:00:00Z"));
  const before = { ...input, start: "2041-03-02T02:00:00Z", end: "2041-03-02T07:01:00Z" };
  const after = { ...input, start: "2041-03-02T12:59:00Z", end: "2041-03-02T18:00:00Z" };
  await expect(run(second, "bookings", before)).rejects.toMatchObject({ status: 409 });
  await expect(run(second, "bookings", { ...after, status: "hold" })).rejects.toMatchObject({
    status: 409,
  });
  await expect(run(owner, "bookings", { ...after, status: "maintenance" })).rejects.toMatchObject({
    status: 409,
  });
  const offer = await run(first, "bookings", { ...after, status: "quote", terms });
  await expect(
    run(second, "transition", { id: offer.id, revision: 1, action: "confirm" }),
  ).rejects.toMatchObject({ status: 409 });
  const csv =
    headings + "\nAB 123,Clio,Compact,Sample,,2041-03-02T12:59:00Z,2041-03-02T14:00:00Z,EUR,50,100,0";
  const preview = await run(owner, "import-preview", { csv });
  expect(preview.review?.errors.join(" ")).toMatch(/overlap/i);
  await run(owner, "settings", { ...settings, version: settings.version + 1 });
  await expect(run(first, "bookings", after)).rejects.toMatchObject({ status: 409 });
  await run(second, "bookings", { ...after, start: "2041-03-02T13:00:00Z" });
  const service = await run(owner, "bookings", { ...before, status: "maintenance" });
  await run(owner, "transition", { id: service.id, revision: 1, action: "cancel" });
  await expect(run(first, "share", { id: service.id, revision: 2 })).rejects.toMatchObject({
    status: 409,
  });
  await expect(run(first, "terms", { id: service.id, revision: 2, terms })).rejects.toMatchObject({
    status: 409,
  });
});

test("guided handovers require the owner for exceptions, and customer reviews bind to one report", async () => {
  const { customer } = await import("../lib/trips");
  const state = () => transaction((db) => workspace(db, owner));
  const settings = (await state()).settings;
  await run(owner, "settings", { ...settings, guided: true });
  const car = await run(owner, "vehicles", {
    model: "Inspection vehicle",
    plate: "ACK-1",
    category: "Small",
  });
  const now = Date.now();
  const interval = {
    ...booking(),
    vehicleId: car.id,
    start: new Date(now - 30000).toISOString(),
    end: new Date(now + 3600000).toISOString(),
  };
  const { id } = await run(first, "bookings", interval);
  const pickup = { id, action: "pickup", revision: 1 };
  await expect(run(first, "transition", pickup)).rejects.toMatchObject({ status: 409 });
  const inspection = {
    odometer: 1100,
    fuel: 70,
    exception: "Camera unavailable",
    notes: "",
    photos: [],
  };
  await expect(run(first, "transition", { ...pickup, inspection })).rejects.toMatchObject({
    status: 403,
  });
  await run(owner, "transition", { ...pickup, inspection });
  const { code, token } = await run(owner, "share", { id, revision: 2 });
  const visit = (payload: object = {}) =>
    transaction((db) => customer(db, { code, token, ...payload }));
  const { inspections } = await visit();
  const inspectionId = inspections[0].id;
  const ack = { action: "acknowledge", revision: 2, inspectionId };
  await expect(visit({ ...ack, revision: 1 })).rejects.toMatchObject({ status: 409 });
  const another = await run(first, "bookings", { ...interval, vehicleId });
  const other = await run(first, "share", { id: another.id, revision: 1 });
  await expect(
    transaction((db) => customer(db, { ...other, ...ack, revision: 1 })),
  ).rejects.toMatchObject({ status: 404 });
  const reviewed = (await visit(ack)).inspections[0];
  expect(reviewed.agreementRevision).toBe(2);
  expect(reviewed.reviewedAt).toBeTruthy();
  expect((await visit(ack)).inspections[0]).toEqual(reviewed);
  const message = {
    action: "request",
    inspectionId,
    key: randomUUID(),
    message: "Please check left door.",
  };
  const flagged = await visit(message);
  expect(flagged.requests[0].subject).toContain("ACK-1");
  expect(flagged.ledger).toHaveLength(0);
  await expect(visit({ ...message, inspectionId: undefined })).rejects.toMatchObject({ status: 409 });
  await pool().query(
    "UPDATE trip_grants SET expires_at=now()-interval '1 second' WHERE booking_id=$1",
    [id],
  );
  await expect(visit()).rejects.toMatchObject({ status: 403 });
  await run(owner, "settings", { ...settings, version: settings.version + 1 });
});

test("quote alternatives are versioned, scoped and confirmed exactly once at the selected price", async () => {
  const { customer } = await import("../lib/trips");
  const add = (actor: Actor, plate: string) =>
    run(actor, "vehicles", { model: plate, plate, category: "Sample" });
  const a = await add(owner, "OPT-1"),
    b = await add(owner, "OPT-2"),
    foreign = await add(outsider, "OPT-3");
  const base = { ...quote(), vehicleId: a.id };
  const alternative = { vehicleId: b.id, terms: { ...terms, rental: 145000, deposit: 200000 } };
  const offer = { ...base, alternatives: [alternative] };
  await expect(
    run(first, "bookings", { ...base, alternatives: [{ ...alternative, vehicleId: foreign.id }] }),
  ).rejects.toMatchObject({ status: 409 });
  await expect(
    run(first, "bookings", { ...base, alternatives: [{ ...alternative, vehicleId: a.id }] }),
  ).rejects.toMatchObject({ status: 422 });
  const { id } = await run(first, "bookings", offer);
  const { token, code } = await run(first, "share", { id, revision: 1 });
  const trip = (payload: object = {}) =>
    transaction((db) => customer(db, { token, code, ...payload }));
  const old = await trip();
  expect(old.alternatives[0].plate).toBe("OPT-2");
  expect(old.alternatives[0]).not.toHaveProperty("vehicleId");
  const revised = { ...alternative, terms: { ...alternative.terms, rental: 140000 } };
  await run(first, "reschedule", { ...offer, id, revision: 1, alternatives: [revised] });
  const accept = { action: "accept", revision: 2, choice: 1 };
  await expect(trip({ ...accept, revision: 1 })).rejects.toMatchObject({ status: 409 });
  const blocker = await run(second, "bookings", { ...base, status: "hold", vehicleId: b.id });
  await expect(trip(accept)).rejects.toMatchObject({ status: 409 });
  expect((await trip()).booking.status).toBe("quote");
  await pool().query("UPDATE bookings SET expires_at=now()-interval '1 minute' WHERE id=$1", [
    blocker.id,
  ]);
  const selected = await trip(accept);
  expect(selected.booking.terms).toEqual(revised.terms);
  expect(selected.plate).toBe("OPT-2");
  expect(selected.alternatives).toHaveLength(0);
  expect((await trip(accept)).booking.revision).toBe(3);
  await expect(trip({ ...accept, choice: 0 })).rejects.toMatchObject({ status: 409 });
  const joined = (await transaction((db) => workspace(db, owner))).bookings.find((b) => b.id === id)!;
  expect(joined.history[0].alternatives[0]).toEqual(alternative);
  expect(joined.history[1].alternatives[0]).toEqual(revised);
  expect(joined.vehicleId).toBe(b.id);

  const race = await run(second, "bookings", {
    ...offer,
    start: "2043-03-01T06:00:00Z",
    end: "2043-03-02T06:00:00Z",
  });
  const grant = await run(second, "share", { id: race.id, revision: 1 });
  const results = await Promise.allSettled(
    [0, 1].map((choice) =>
      transaction((db) => customer(db, { ...grant, action: "accept", revision: 1, choice })),
    ),
  );
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  const events = await pool().query("SELECT choice FROM trip_acceptances WHERE booking_id=$1", [
    race.id,
  ]);
  expect(events.rowCount).toBe(1);
  expect(events.rows[0].choice).toBe(results.findIndex((r) => r.status === "fulfilled"));
});

test("an extension request survives a collision, commits with its staff decision and stays at the agreed price", async () => {
  const { customer } = await import("../lib/trips");
  const car = await run(owner, "vehicles", {
    model: "Hatchback",
    plate: "CHANGE-1",
    category: "Compact",
  });
  const now = Date.now();
  const at = (minutes: number) => new Date(now + minutes * 60000).toISOString();
  const interval = { ...booking(), vehicleId: car.id, terms, start: at(-5), end: at(60) };
  const { id } = await run(first, "bookings", interval);
  await run(first, "transition", { id, revision: 1, action: "pickup" });
  const grant = await run(first, "share", { id, revision: 2 });
  const trip = (payload: object = {}) => transaction((db) => customer(db, { ...grant, ...payload }));
  const change = {
    action: "change",
    change: "extension",
    revision: 2,
    key: randomUUID(),
    message: "More time please.",
    desired: at(90),
  };
  const pending = await trip(change);
  expect(Date.parse(pending.booking.end)).toBe(Date.parse(interval.end));
  expect((await trip(change)).requests).toHaveLength(1);
  await expect(trip({ ...change, key: randomUUID() })).rejects.toMatchObject({ status: 409 });
  const requestId = pending.requests[0].id;
  const decide = {
    id,
    requestId,
    revision: 2,
    answer: "Approved at the same price.",
    decision: "approved",
  };
  await expect(run(second, "reply", decide)).rejects.toMatchObject({ status: 409 });
  const blocker = await run(first, "bookings", { ...interval, start: at(80), end: at(120) });
  await expect(run(second, "decide", decide)).rejects.toMatchObject({ status: 409 });
  const still = await trip();
  expect(still.requests[0].decision).toBeNull();
  expect(still.booking.end).toBe(pending.booking.end);
  await run(first, "transition", { id: blocker.id, revision: 1, action: "cancel" });
  await run(second, "decide", decide);
  const changed = await trip();
  expect(changed.requests[0].resultRevision).toBe(changed.booking.revision);
  expect(Date.parse(changed.booking.end)).toBe(Date.parse(change.desired));
  expect(changed.booking.terms).toEqual(terms);
  await expect(trip({ action: "withdraw", requestId })).rejects.toMatchObject({ status: 409 });
  const other = { ...change, key: randomUUID(), revision: 3, desired: at(110) };
  const withdrawn = (await trip(other)).requests[0];
  await trip({ action: "withdraw", requestId: withdrawn.id });
  await expect(
    run(first, "decide", { ...decide, revision: 3, requestId: withdrawn.id }),
  ).rejects.toMatchObject({ status: 409 });
  const stale = (await trip({ ...other, key: randomUUID() })).requests[0];
  await run(first, "extend", { id, revision: 3, end: at(100), extra: 300 });
  await expect(
    run(first, "decide", { ...decide, revision: 4, requestId: stale.id }),
  ).rejects.toMatchObject({ status: 409 });
  await run(first, "decide", {
    ...decide,
    revision: 4,
    requestId: stale.id,
    decision: "declined",
    answer: "Please recheck.",
  });
  expect((await trip()).requests[0].decision).toBe("declined");
});

test("handover claims resolve once and release on pickup and staff revocation without changing terms", async () => {
  const car = await run(owner, "vehicles", {
    model: "Team car",
    plate: "TEAM-2",
    category: "Compact",
  });
  const { id } = await run(first, "bookings", {
    ...booking(),
    terms,
    vehicleId: car.id,
    start: new Date(Date.now() - 60000).toISOString(),
    end: new Date(Date.now() + 600000).toISOString(),
  });
  const state = () => transaction((db) => workspace(db, owner));
  const find = async () => (await state()).bookings.find((b) => b.id === id)!;
  const args = { id, revision: 1, handoverVersion: 1 };
  await expect(run(owner, "assign", { ...args, assigneeId: outsider.id })).rejects.toMatchObject({
    status: 404,
  });
  await expect(run(first, "assign", { ...args, assigneeId: second.id })).rejects.toMatchObject({
    status: 403,
  });
  const results = await Promise.allSettled(
    [first, second].map((actor) => run(actor, "assign", { ...args, assigneeId: actor.id })),
  );
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  const claimed = await find();
  expect(claimed.revision).toBe(1);
  expect(claimed.handoverVersion).toBe(2);
  expect(claimed.assignedTo).toBe(results[0].status === "fulfilled" ? first.id : second.id);
  const other = claimed.assignedTo === first.id ? second : first;
  await expect(
    run(other, "assign", { ...args, assigneeId: other.id, handoverVersion: 2 }),
  ).rejects.toMatchObject({ status: 403 });
  const team = await transaction((db) => workspace(db, first));
  expect(team.members[0]).not.toHaveProperty("email");
  expect(team.team).toHaveLength(0);
  await run(first, "transition", { id, revision: 1, action: "pickup" });
  const pickup = await find();
  expect(pickup.assignedTo).toBeNull();
  const employee = (
    await pool().query(
      "INSERT INTO staff(agency_id,name,role) VALUES($1,'Temporary','employee') RETURNING id",
      [owner.agency],
    )
  ).rows[0];
  await run(owner, "assign", {
    id,
    revision: 2,
    handoverVersion: pickup.handoverVersion,
    assigneeId: employee.id,
  });
  expect((await state()).activity[0].event).toBe("Temporary");
  await run(owner, "disable", { id: employee.id });
  expect((await find()).assignedTo).toBeNull();
  expect((await find()).terms).toEqual(terms);
});

test("a complete four-angle inspection shares only the submitted set and keeps the original bytes private", async () => {
  const { customer } = await import("../lib/trips");
  const { upload, readPhoto } = await import("../lib/evidence");
  const { default: sharp } = await import("sharp");
  const car = await run(owner, "vehicles", {
    model: "Photo car",
    plate: "FOUR-1",
    category: "Family",
  });
  const now = Date.now();
  const { id } = await run(first, "bookings", {
    ...booking(),
    vehicleId: car.id,
    start: new Date(now - 5000).toISOString(),
    end: new Date(now + 3600000).toISOString(),
  });
  const grant = await run(first, "share", { id, revision: 1 });
  const view = () => transaction((db) => customer(db, grant));
  const original = await sharp({
    create: { width: 210, height: 140, channels: 3, background: "pink" },
  })
    .withMetadata({ orientation: 6 })
    .png()
    .toBuffer();
  const slot = {
    bookingId: id,
    vehicleId: car.id,
    phase: "pickup",
    angle: "front",
    revision: 1,
    key: randomUUID(),
    previous: null,
  };
  await expect(
    transaction((db) => upload(db, first, slot, Buffer.from("invalid image"))),
  ).rejects.toMatchObject({ status: 422 });
  const stale = await transaction((db) => upload(db, first, slot, original));
  await expect(transaction((db) => readPhoto(db, first.agency, stale.id, id))).rejects.toMatchObject({
    status: 404,
  });
  const photos = await Promise.all(
    ["front", "right", "back", "left"].map((angle) =>
      transaction((db) =>
        upload(
          db,
          first,
          { ...slot, angle, key: randomUUID(), previous: angle === "front" ? stale.id : null },
          original,
        ),
      ),
    ),
  );
  expect((await view()).photos).toHaveLength(0);
  await expect(transaction((db) => readPhoto(db, first.agency, stale.id))).rejects.toMatchObject({
    status: 404,
  });
  const inspection = {
    odometer: 100,
    fuel: 100,
    notes: "Four clear panels",
    exception: "",
    photos: photos.map((p) => p.id),
  };
  await expect(
    run(first, "transition", {
      id,
      revision: 1,
      action: "pickup",
      inspection: { ...inspection, photos: [stale.id, ...inspection.photos.slice(1)] },
    }),
  ).rejects.toMatchObject({ status: 409 });
  await run(first, "transition", { id, revision: 1, action: "pickup", inspection });
  expect((await view()).photos).toHaveLength(4);
  const preview = await transaction((db) => readPhoto(db, owner.agency, photos[0].id, id));
  const metadata = await sharp(preview).metadata();
  expect(metadata.format).toBe("jpeg");
  expect(metadata.exif).toBeUndefined();
  expect(metadata.width).toBe(140);
  expect(metadata.height).toBe(210);
  await expect(
    transaction((db) => readPhoto(db, first.agency, photos[0].id, randomUUID())),
  ).rejects.toMatchObject({ status: 404 });
  const stored = await pool().query(
    "SELECT original FROM inspection_photos WHERE agency_id=$1 AND id=$2",
    [owner.agency, photos[0].id],
  );
  expect(stored.rows[0].original.equals(original)).toBe(true);
});

test("unchanged refreshes stay scoped and expire even without a staff edit", async () => {
  const { refreshWorkspace } = await import("../lib/refresh");
  const { customer } = await import("../lib/trips");
  const session = async (person: Actor) =>
    (await pool().query("INSERT INTO sessions(staff_id) VALUES ($1) RETURNING id", [person.id]))
      .rows[0].id;
  const token = await session(owner);
  const employee = await session(first);
  const read = (version: string | null) => refreshWorkspace(token, version);
  const start = await read(null);
  expect(start.version).toBeTruthy();
  expect((await read(start.version)).data).toBeNull();
  expect((await refreshWorkspace(employee, start.version)).data?.actor.id).toBe(first.id);
  await run(outsider, "vehicles", { model: "Foreign", plate: "POLL-001", category: "Test" });
  expect((await read(start.version)).data).toBeNull();
  const car = await run(owner, "vehicles", {
    model: "Poll vehicle",
    plate: "POLL-002",
    category: "Test",
  });
  const added = await read(start.version);
  expect(added.data?.vehicles.some((v) => v.id === car.id)).toBe(true);
  expect((await read(added.version)).data).toBeNull();
  const { id } = await run(first, "bookings", { ...quote(), vehicleId: car.id });
  const grant = await run(owner, "share", { id, revision: 1 });
  const shared = await read(added.version);
  const request = { ...grant, action: "request", message: "Pickup location?", key: randomUUID() };
  await transaction((db) => customer(db, request));
  const asked = await read(shared.version);
  expect(asked.data?.bookings.find((b) => b.id === id)?.requests[0].message).toBe("Pickup location?");
  // Prepare an imminent expiry, then let the clock cross it without any write.
  await pool().query(
    "UPDATE trip_grants SET expires_at=clock_timestamp()+interval '500 milliseconds' WHERE booking_id=$1",
    [id],
  );
  const active = await read(asked.version);
  expect(active.data?.bookings.find((b) => b.id === id)?.linkExpiry).toBeTruthy();
  await pool().query(
    "SELECT pg_sleep_until(expires_at + interval '1 millisecond') FROM trip_grants WHERE booking_id=$1",
    [id],
  );
  const expired = await read(active.version);
  expect(expired.data?.bookings.find((b) => b.id === id)?.linkExpiry).toBeNull();

  await pool().query(
    "UPDATE bookings SET expires_at=clock_timestamp()+interval '500 milliseconds' WHERE id=$1",
    [id],
  );
  const offer = await read(expired.version);
  expect(offer.data?.bookings.find((b) => b.id === id)?.status).toBe("quote");
  await pool().query(
    "SELECT pg_sleep_until(expires_at + interval '1 millisecond') FROM bookings WHERE id=$1",
    [id],
  );
  const refreshed = await read(offer.version);
  expect(refreshed.data?.bookings.find((b) => b.id === id)?.status).toBe("expired");
  const final = await read(refreshed.version);
  expect((await read(final.version)).data).toBeNull();
  await pool().query("DELETE FROM sessions WHERE id=$1", [token]);
  await expect(read(final.version)).rejects.toMatchObject({ status: 401 });
});

test("history is paged, searchable and agency scoped while unsettled work stays on the desk", async () => {
  const { historyPage, pageSize } = await import("../lib/records");
  const { refreshWorkspace } = await import("../lib/refresh");
  const { customer } = await import("../lib/trips");
  const token = (
    await pool().query("INSERT INTO sessions(staff_id) VALUES($1) RETURNING id", [first.id])
  ).rows[0].id;
  const read = async (focus?: string) => (await refreshWorkspace(token, null, focus)).data!;
  const foreignCar = await run(outsider, "vehicles", {
    model: "Foreign",
    plate: "OTHER-77",
    category: "Compact",
  });
  const foreign = await run(outsider, "bookings", {
    ...booking(),
    vehicleId: foreignCar.id,
    title: "History fixture outsider",
  });
  await run(outsider, "transition", { id: foreign.id, revision: 1, action: "cancel" });
  const live = await run(owner, "bookings", {
    ...booking(),
    start: "2041-02-01T12:00:00Z",
    end: "2041-02-02T12:00:00Z",
  });
  const fixtures = (
    await pool().query(
      `INSERT INTO bookings (agency_id,vehicle_id,title,phone,starts_at,ends_at,returned_at,status,terms)
      SELECT $1,$2,'History fixture '||n,'555-'||n,now()-interval '3 years',now()-interval '2 years',
        now()-interval '2 years','returned',
        '{"currency":"GBP","rental":3000,"deposit":1000,"advance":0,"conditions":"Test"}'::jsonb
      FROM generate_series(1,$3::integer) n ORDER BY n RETURNING id,reference`,
      [owner.agency, vehicleId, pageSize * 2 + 4],
    )
  ).rows;
  const id: string = fixtures[0].id;
  const initial = await read();
  const before = initial.historyBefore;
  expect(before).toBeTruthy();
  expect(initial.bookings.filter((b) => b.title.startsWith("History fixture"))).toHaveLength(
    pageSize,
  );
  expect(initial.bookings.some((b) => b.id === id)).toBe(false);
  expect(initial.bookings.some((b) => b.id === live.id)).toBe(true);
  const search = (actor: Actor, more: object = {}) =>
    transaction((db) => historyPage(db, actor, { before, query: "history fixture", ...more }));
  const a = await search(first);
  expect(a.bookings).toHaveLength(pageSize);
  expect(a.before).toBeTruthy();
  const b = await search(second, { before: a.before });
  expect(b.before).toBeNull();
  const results = [...a.bookings, ...b.bookings];
  expect(results.map((row) => row.id)).toEqual(
    fixtures
      .slice(0, -pageSize)
      .reverse()
      .map((row) => row.id),
  );
  expect(
    (await search(first, { query: "555-22", currency: "GBP", priced: true })).bookings,
  ).toHaveLength(1);
  expect(
    (await search(first, { query: "555-22", currency: "USD", priced: true })).bookings,
  ).toHaveLength(0);
  expect((await search(first, { query: "%" })).bookings).toHaveLength(0);
  expect((await search(first, { status: "expired" })).bookings).toHaveLength(0);
  expect((await search(outsider)).bookings.map((b) => b.id)).toEqual([foreign.id]);
  await expect(search(first, { before: "9999999999999999999" })).rejects.toThrow();
  const pinned = await refreshWorkspace(token, null, id);
  expect(pinned.data?.focused?.history[0].terms?.currency).toBe("GBP");
  expect((await refreshWorkspace(token, pinned.version, id)).data).toBeNull();
  expect((await refreshWorkspace(token, pinned.version, fixtures[1].id)).data?.focused?.id).toBe(
    fixtures[1].id,
  );
  expect((await read(foreign.id)).focused).toBeUndefined();
  const exported = (await run(owner, "export", {})).archive!;
  expect(exported.bookings.filter((row) => row.title.startsWith("History fixture"))).toHaveLength(
    fixtures.length,
  );
  const entries = async (revision: number, kind: string, target?: string) =>
    run(owner, "money", {
      id,
      revision,
      kind,
      amount: 1000,
      method: "cash",
      note: "History test",
      target,
    });
  await entries(1, "collect");
  await entries(2, "review");
  const pending = (await read()).bookings.find((b) => b.id === id)!;
  expect(pending.ledger.map((e) => e.kind)).toEqual(["collect", "review"]);
  expect(
    (await search(first, { query: fixtures[0].reference })).bookings.some((b) => b.id === id),
  ).toBe(false);
  await entries(3, "approve", pending.ledger[1].id);
  const settled = await read(id);
  expect(settled.focused?.ledger[2].kind).toBe("approve");
  expect(settled.bookings.some((b) => b.id === id)).toBe(false);
  await entries(4, "reverse", settled.focused!.ledger[2].id);
  expect((await read()).bookings.some((b) => b.id === id)).toBe(true);
  await entries(5, "refund");
  const refund = (await read(id)).focused!;
  expect(refund.ledger.at(-1)?.kind).toBe("refund");
  await entries(6, "reverse", refund.ledger.at(-1)!.id);
  expect((await read()).bookings.some((b) => b.id === id)).toBe(true);
  await entries(7, "refund");
  const grant = await run(owner, "share", { id, revision: 8 });
  await transaction((db) =>
    customer(db, {
      ...grant,
      action: "request",
      message: "Can I have my receipt?",
      key: randomUUID(),
    }),
  );
  const reopened = (await read()).bookings.find((b) => b.id === id)!;
  expect(reopened.requests[0].message).toContain("receipt");
  await run(first, "reply", {
    id,
    revision: 8,
    requestId: reopened.requests[0].id,
    answer: "Please print your trip statement.",
  });
  expect((await read()).bookings.some((b) => b.id === id)).toBe(false);
  expect((await read(id)).focused?.requests[0].answer).toContain("statement");
});

test("one recovery wins, retires the saved code and invalidates old sessions without exposing secrets", async () => {
  const { authenticate, identify, manageAccount, limitLogin } = await import("../lib/auth");
  const auth = (action: string, input: object) =>
    transaction((db) => authenticate(db, action, input));
  const email = randomUUID() + "@example.test";
  const current = randomUUID();
  const session = await auth("register", {
    email,
    password: current,
    company: "North",
    name: "Owner",
    zone: "UTC",
  });
  const actor = await transaction((db) => identify(db, session));
  const other = await auth("login", { email, password: current });
  const update = (operation: string, password = current, expected = actor.id) =>
    transaction((db) => manageAccount(db, session, expected, { operation, current: password }));
  await expect(update("new-code", current, first.id)).rejects.toMatchObject({ status: 409 });
  await expect(update("new-code", randomUUID())).rejects.toMatchObject({ status: 403 });
  const abandoned = (await update("new-code")).code!;
  const code = (await update("new-code")).code!;
  const password = randomUUID();
  const reset = (value: string, address = email) =>
    auth("recover", { code: value, password, email: address });
  await expect(reset(abandoned)).rejects.toMatchObject({ status: 401 });
  await expect(reset(code, "other@example.test")).rejects.toMatchObject({ status: 401 });
  const outcomes = await Promise.allSettled([
    reset(code),
    reset(code.toLowerCase().replaceAll("-", " ")),
  ]);
  expect(outcomes.filter((o) => o.status === "fulfilled")).toHaveLength(1);
  expect(outcomes.find((o) => o.status === "rejected")).toMatchObject({ reason: { status: 401 } });
  await expect(reset(code)).rejects.toMatchObject({ status: 401 });
  for (const id of [session, other]) {
    await expect(transaction((db) => identify(db, id))).rejects.toMatchObject({ status: 401 });
  }
  await expect(auth("login", { email, password: current })).rejects.toMatchObject({ status: 401 });
  const login = await auth("login", { email, password });
  const fresh = await transaction((db) => identify(db, login));
  expect(fresh.id).toBe(actor.id);
  expect(fresh.recoveryCreated).toBeNull();
  const records = await transaction((db) => workspace(db, fresh));
  expect(records.activity.filter((a) => a.action === "recover")).toHaveLength(1);
  expect(JSON.stringify(records)).not.toContain(code);
  expect(JSON.stringify(records)).not.toContain(password);
  const commands = await pool().query("SELECT * FROM commands WHERE actor_id=$1", [actor.id]);
  expect(commands.rowCount).toBe(0);
  const credentials = { email, password };
  for (let n = 0; n < 10; n++) await limitLogin(credentials, true);
  await expect(limitLogin(credentials, true)).rejects.toMatchObject({ status: 429 });
  await expect(limitLogin(credentials)).resolves.toBeUndefined();
});

test("a disabled employee cannot reuse a saved code, and revocation is immediate", async () => {
  const { authenticate, identify, manageAccount } = await import("../lib/auth");
  const email = randomUUID() + "@example.test";
  const password = randomUUID();
  const { token } = await run(owner, "invite", { email });
  const session = await transaction((db) =>
    authenticate(db, "join", { email, password, name: "Accounts", token }),
  );
  const employee = await transaction((db) => identify(db, session));
  const change = (operation: string) =>
    transaction((db) => manageAccount(db, session, employee.id, { operation, current: password }));
  const reset = (code: string) =>
    transaction((db) => authenticate(db, "recover", { email, code, password: randomUUID() }));
  const old = (await change("new-code")).code!;
  await change("revoke-code");
  await expect(reset(old)).rejects.toMatchObject({ status: 401 });
  const code = (await change("new-code")).code!;
  await run(owner, "disable", { id: employee.id });
  await expect(reset(code)).rejects.toMatchObject({ status: 401 });
  await expect(change("new-code")).rejects.toMatchObject({ status: 401 });
  expect(
    (await pool().query("SELECT recovery_hash FROM staff WHERE id=$1", [employee.id])).rows[0]
      .recovery_hash,
  ).toBeNull();
});

test("trip and photo checks share one temporary pause and a new grant has its own counter", async () => {
  const { tripTransaction, authorizeTrip, customer } = await import("../lib/trips");
  const { id } = await run(owner, "bookings", {
    ...booking(),
    start: "2043-01-01T11:00:00Z",
    end: "2043-01-02T11:00:00Z",
  });
  const issue = () => run(owner, "share", { id, revision: 1 });
  const grant = await issue();
  const wrong = { ...grant, code: "incorrect" };
  const attempt = (data: object) => tripTransaction((db) => customer(db, data));
  const attempts = await Promise.allSettled(
    Array.from({ length: 10 }, (_, i) =>
      i % 2 === 0 ? attempt(wrong) : tripTransaction((db) => authorizeTrip(db, wrong)),
    ),
  );
  expect(attempts.filter((a) => a.status === "rejected" && a.reason.status === 403)).toHaveLength(9);
  expect(attempts.filter((a) => a.status === "rejected" && a.reason.status === 429)).toHaveLength(1);
  await expect(attempt(grant)).rejects.toMatchObject({ status: 429 });
  await expect(tripTransaction((db) => authorizeTrip(db, grant))).rejects.toMatchObject({
    status: 429,
  });
  const desk = await transaction((db) => workspace(db, owner));
  expect(desk.bookings.find((b) => b.id === id)?.linkPausedUntil).toBeTruthy();
  await pool().query(
    "UPDATE trip_grants SET failed_since=now()-interval '11 minutes' WHERE booking_id=$1",
    [id],
  );
  expect((await attempt(grant)).booking.status).toBe("confirmed");
  await expect(attempt(wrong)).rejects.toMatchObject({ status: 403 });
  expect(
    (await pool().query("SELECT failures FROM trip_grants WHERE booking_id=$1", [id])).rows[0]
      .failures,
  ).toBe(1);
  const replacement = await issue();
  await expect(attempt(grant)).rejects.toMatchObject({ status: 403 });
  expect((await attempt(replacement)).booking.status).toBe("confirmed");
  expect(
    (await pool().query("SELECT failures FROM trip_grants WHERE booking_id=$1", [id])).rows[0]
      .failures,
  ).toBe(0);
});

test("owner register splits currencies at local midnight, excludes opening balances and applies reversals", async () => {
  const { dailyRegister } = await import("../lib/register");
  const car = await run(owner, "vehicles", {
    model: "Register test",
    plate: "REG 400",
    category: "Compact",
  });
  const scheduled = (date: string, currency: string) =>
    run(owner, "bookings", {
      ...booking(),
      vehicleId: car.id,
      start: date + "T12:00:00Z",
      end: date + "T17:00:00Z",
      terms: { ...terms, currency },
    });
  const usd = await scheduled("2047-01-01", "USD");
  const eur = await scheduled("2047-01-02", "EUR");
  const now = Date.parse("2047-01-02T13:00:00Z");
  await transaction(async (db) => {
    const entry = async (
      id: string,
      revision: number,
      hour: string,
      kind: string,
      amount: number,
      method = "cash",
      target?: string,
    ) => {
      return (
        await db.query(
          `INSERT INTO ledger(agency_id,booking_id,actor_id,revision,recorded_at,kind,amount,method,note,target)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,'Test',$9) RETURNING id`,
          [owner.agency, id, owner.id, revision, hour, kind, amount, method, target],
        )
      ).rows[0].id;
    };
    await entry(usd.id!, 2, "2047-01-01T22:59Z", "rental", 1000);
    await entry(usd.id!, 3, "2047-01-01T23:00Z", "rentalRefund", 100);
    await entry(usd.id!, 4, "2047-01-01T23:00Z", "collect", 500, "opening");
    const mistaken = await entry(usd.id!, 5, "2047-01-01T22:00Z", "collect", 2000);
    await entry(usd.id!, 6, "2047-01-02T00:30Z", "reverse", 2000, "", mistaken);
    await entry(eur.id!, 2, "2047-01-02T12:00Z", "collect", 9000);
    await entry(eur.id!, 3, "2047-01-02T12:05Z", "refund", 3000);
    const review = await entry(eur.id!, 4, "2047-01-02T12:10Z", "review", 500);
    await entry(eur.id!, 5, "2047-01-02T12:15Z", "approve", 500, "", review);
    await entry(eur.id!, 6, "2046-12-01T12:00Z", "rental", 200);
    expect(await dailyRegister(db, { ...owner, zone: "Europe/Paris" }, now)).toEqual([
      {
        date: "2047-01-01",
        currency: "USD",
        paid: 1000,
        refunded: 0,
        collected: 0,
        released: 0,
        retained: 0,
      },
      {
        date: "2047-01-02",
        currency: "EUR",
        paid: 0,
        refunded: 0,
        collected: 9000,
        released: 3000,
        retained: 500,
      },
      {
        date: "2047-01-02",
        currency: "USD",
        paid: 0,
        refunded: 100,
        collected: 0,
        released: 0,
        retained: 0,
      },
    ]);
    expect(await dailyRegister(db, outsider, now)).toEqual([]);
    expect(await dailyRegister(db, first, now)).toEqual([]);
    expect(await workspace(db, first)).not.toHaveProperty("register");
    expect(await workspace(db, owner)).toHaveProperty("register");
  });
});

test("only an owner can publish a curated catalogue and its own dedicated photos", async () => {
  const { readCatalogue, readEditor, readCatalogueImage, uploadCatalogueImage } =
    await import("../lib/publication");
  const { default: sharp } = await import("sharp");
  const image = await sharp({ create: { width: 12, height: 12, channels: 3, background: "#475d7a" } })
    .png()
    .toBuffer();
  const upload = (person: Actor, id: string) =>
    transaction((db) => uploadCatalogueImage(db, person, id, image));
  const visible = (slug: string) => transaction((db) => readCatalogue(db, slug));
  const photo = (id: string, scope: Actor | string) =>
    transaction((db) => readCatalogueImage(db, id, scope));
  const slug = "atlas-public";
  const foreignCar = (
    await run(outsider, "vehicles", { plate: "FOREIGN 500", category: "Berline", model: "Outside" })
  ).id!;
  const original = await transaction((db) => readEditor(db, owner));
  expect(original.site.published).toBe(false);
  expect(await visible(slug)).toBeNull();
  await expect(transaction((db) => readEditor(db, first))).rejects.toMatchObject({ status: 403 });
  await expect(upload(first, vehicleId)).rejects.toMatchObject({ status: 403 });
  await expect(upload(owner, foreignCar)).rejects.toMatchObject({ status: 404 });
  const privateId = (await upload(outsider, foreignCar)).id;
  const id = (await upload(owner, vehicleId)).id;
  expect(await photo(id, outsider)).toBeNull();
  expect(await photo(id, slug)).toBeNull();
  const offer = { vehicle: vehicleId, rate: 34500, gearbox: "Manuelle", seats: 5, photo: id };
  const site = {
    ...original.site,
    phone: "+212 555 01 02 03",
    name: "Agence test",
    city: "Tanger",
    offers: [offer],
  };
  const form = { action: "publish", slug, site, revision: 0 };
  await expect(run(first, "site", form)).rejects.toMatchObject({ status: 403 });
  await expect(run(owner, "site", { ...form, slug: "exemple" })).rejects.toMatchObject({
    name: "ZodError",
  });
  await expect(
    run(owner, "site", { ...form, site: { ...site, offers: [{ ...offer, vehicle: foreignCar }] } }),
  ).rejects.toMatchObject({ status: 422 });
  await expect(
    run(owner, "site", { ...form, site: { ...site, offers: [{ ...offer, photo: privateId }] } }),
  ).rejects.toMatchObject({ status: 422 });
  await run(owner, "site", { ...form, action: "draft" });
  expect(await visible(slug)).toBeNull();
  expect(await photo(id, slug)).toBeNull();
  await expect(
    run(outsider, "site", {
      ...form,
      site: { ...site, offers: [{ ...offer, vehicle: foreignCar, photo: privateId }] },
    }),
  ).rejects.toMatchObject({ status: 409 });
  const key = randomUUID();
  await run(owner, "site", { ...form, revision: 1 }, key);
  await run(owner, "site", { ...form, revision: 1 }, key);
  const view = await visible(slug);
  expect(view?.cars).toEqual([
    {
      model: "Clio",
      category: "Compact",
      rate: 34500,
      gearbox: "Manuelle",
      seats: 5,
      picture: null,
      image: "/agences/" + slug + "/photos/" + id,
    },
  ]);
  expect(JSON.stringify(view)).not.toContain(vehicleId);
  expect(JSON.stringify(view)).not.toContain("AB 123");
  expect(await photo(id, slug)).toBeTruthy();
  expect(await photo(id, "other")).toBeNull();
  expect(await photo(privateId, slug)).toBeNull();
  await expect(run(owner, "site", { action: "withdraw", revision: 1 })).rejects.toMatchObject({
    status: 409,
  });
  const replacement = (await upload(owner, vehicleId)).id;
  expect(await photo(id, slug)).toBeTruthy();
  expect(await photo(replacement, slug)).toBeNull();
  await run(owner, "site", {
    ...form,
    revision: 2,
    site: { ...site, offers: [{ ...offer, photo: replacement }] },
  });
  expect(await photo(id, slug)).toBeNull();
  expect(await photo(replacement, slug)).toBeTruthy();
  await run(owner, "site", { action: "withdraw", revision: 3 });
  expect(await visible(slug)).toBeNull();
  expect(await photo(replacement, slug)).toBeNull();
  expect(await photo(replacement, owner)).toBeTruthy();
});

test("a private vehicle photo is atomic, isolated, replayable and safe against concurrent replacements", async () => {
  const { readVehiclePhoto } = await import("../lib/vehicle-photos");
  const { readCatalogueImage } = await import("../lib/publication");
  const { default: sharp } = await import("sharp");
  const bytes = await sharp({
    create: { width: 1600, height: 900, channels: 3, background: "#8d3529" },
  })
    .withMetadata({ orientation: 6 })
    .jpeg()
    .toBuffer();
  const form = { model: "Seat Leon", plate: "PHOTO-554", category: "Compacte" };
  const save = (person: Actor, action: string, input: object, file?: Buffer, key = randomUUID()) =>
    transaction((db) => execute(db, person, action, input, key, file));
  const read = (person: Actor, id: string, thumb = false) =>
    transaction((db) => readVehiclePhoto(db, person.agency, id, thumb));
  const cars = async (person: Actor) =>
    (await transaction((db) => workspace(db, person))).vehicles.filter((v) => v.plate === form.plate);
  await expect(save(first, "vehicles", form, bytes)).rejects.toMatchObject({ status: 403 });
  await expect(save(owner, "vehicles", form, Buffer.from("bad file"))).rejects.toMatchObject({
    status: 422,
  });
  await expect(save(owner, "vehicles", form, Buffer.alloc(8388609))).rejects.toMatchObject({
    status: 413,
  });
  expect(await cars(owner)).toHaveLength(0);
  const key = randomUUID();
  const { id } = await save(owner, "vehicles", form, bytes, key);
  expect((await save(owner, "vehicles", form, bytes, key)).id).toBe(id);
  await expect(save(owner, "vehicles", form, Buffer.from("different"), key)).rejects.toMatchObject({
    status: 409,
  });
  await expect(save(owner, "vehicles", form, bytes)).rejects.toMatchObject({ status: 409 });
  const staffCars = await cars(first);
  expect(staffCars).toHaveLength(1);
  const previous = staffCars[0].photoId!;
  expect(previous).toBeTruthy();
  expect(JSON.stringify(staffCars)).not.toContain("jpeg");
  const jpeg = await read(first, previous);
  const meta = await sharp(jpeg).metadata();
  expect(meta).toMatchObject({ format: "jpeg", height: 1000 });
  expect(meta.exif).toBeUndefined();
  expect((await sharp(await read(owner, previous, true)).metadata()).width).toBeLessThanOrEqual(300);
  await expect(read(outsider, previous)).rejects.toMatchObject({ status: 404 });
  expect(await transaction((db) => readCatalogueImage(db, previous, owner))).toBeNull();
  const patch = { vehicleId: id, previous, action: "replace" };
  await expect(save(first, "vehicle-photo", patch, bytes)).rejects.toMatchObject({ status: 403 });
  await expect(save(outsider, "vehicle-photo", patch, bytes)).rejects.toMatchObject({ status: 404 });
  await expect(save(owner, "vehicle-photo", patch)).rejects.toMatchObject({ status: 422 });
  await expect(save(owner, "vehicle-photo", patch, Buffer.from("bad file"))).rejects.toMatchObject({
    status: 422,
  });
  expect(await read(owner, previous)).toEqual(jpeg);
  await expect(
    run(first, "catalogue-copy", { vehicleId: id, photoId: previous }),
  ).rejects.toMatchObject({ status: 403 });
  await expect(run(owner, "catalogue-copy", { vehicleId, photoId: previous })).rejects.toMatchObject({
    status: 404,
  });
  const copy = (await run(owner, "catalogue-copy", { vehicleId: id, photoId: previous })).id!;
  expect(copy).not.toBe(previous);
  const concurrent = await Promise.allSettled([
    save(owner, "vehicle-photo", patch, bytes),
    save(owner, "vehicle-photo", patch, bytes),
  ]);
  expect(concurrent.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(concurrent.find((r) => r.status === "rejected")).toMatchObject({ reason: { status: 409 } });
  const next = (await cars(first))[0].photoId!;
  expect(next).not.toBe(previous);
  await expect(read(owner, previous)).rejects.toMatchObject({ status: 404 });
  await expect(run(owner, "vehicle-photo", { ...patch, action: "remove" })).rejects.toMatchObject({
    status: 409,
  });
  await run(owner, "vehicle-photo", { ...patch, previous: next, action: "remove" });
  expect((await cars(first))[0].photoId).toBeNull();
  await expect(read(first, next)).rejects.toMatchObject({ status: 404 });
  expect(await transaction((db) => readCatalogueImage(db, copy, owner))).toEqual(jpeg);
});
