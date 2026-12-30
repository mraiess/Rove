import { setVehiclePhoto } from "./vehicle-photos";
import { saveSite, uploadCatalogueImage } from "./publication";
import { dailyRegister } from "./register";
import { transfer } from "./transfers";
import { staffRecords } from "./records";
import { inspect } from "./evidence";
import { decideChange } from "./changes";
import { sharing } from "./trips";
import { currencyCodes } from "./money";
import { alternatives, confirmOffer, saveOptions, selection } from "./offers";
import { settingsFor } from "./availability";
import { randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { z } from "zod";
import type { Actor, Result, Workspace, Status } from "./types";
export type { Actor } from "./types";

import { Problem, digest } from "./problem";
export { Problem, digest };
import { postMoney, pricing, validateTotals } from "./accounts";
const label = z.string().trim().min(1).max(80);
export const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
const current = z.object({ id: z.uuid(), revision: z.number().int().positive() });
const reservation = z.object({
  vehicleId: z.uuid(),
  title: label,
  phone: z.string().trim().max(35),
  start: z.iso.datetime({ offset: true }),
  end: z.iso.datetime({ offset: true }),
  status: z.enum(["confirmed", "hold", "maintenance", "quote"]),
  terms: pricing.nullish(),
  alternatives: alternatives.optional(),
  settingsVersion: z.number().int().positive().optional(),
  instructions: z.string().trim().max(500).optional(),
});

export async function expireHolds(db: PoolClient, agency: string) {
  await db.query(
    `UPDATE bookings SET status='expired', revision=revision+1
    WHERE agency_id=$1 AND status IN ('quote','hold') AND expires_at <= now()`,
    [agency],
  );
}

export async function workspace(
  db: PoolClient,
  actor: Actor,
  scope: "export" | { focus?: string } = {},
): Promise<Workspace> {
  const args = [actor.agency];
  await expireHolds(db, actor.agency);
  const settings = await settingsFor(db, actor.agency);
  const vehicles = await db.query(
    `SELECT v.id,model,plate,picture,category,
    p.id AS "photoId",
    needs_clearance AS "needsClearance",return_revision AS "returnRevision"
    FROM vehicles v LEFT JOIN vehicle_photos p ON p.agency_id=v.agency_id AND p.vehicle_id=v.id
       WHERE v.agency_id=$1 ORDER BY v.position`,
    args,
  );
  const records = await staffRecords(db, actor, scope);
  const team =
    actor.role === "owner"
      ? (
          await db.query(
            `SELECT id,name,email,role FROM staff
    WHERE agency_id=$1 AND NOT disabled ORDER BY role DESC,name`,
            args,
          )
        ).rows
      : [];
  const members =
    actor.role === "owner"
      ? team.map(({ id, name }) => ({ id, name }))
      : (
          await db.query(
            "SELECT id,name FROM staff WHERE agency_id=$1 AND NOT disabled ORDER BY name",
            args,
          )
        ).rows;
  const invites =
    actor.role === "owner"
      ? (
          await db.query(
            `SELECT email,expires_at AS expires FROM invites
    WHERE agency_id=$1 AND expires_at>now() ORDER BY email`,
            args,
          )
        ).rows
      : [];
  const activity =
    actor.role === "owner"
      ? (
          await db.query(
            `SELECT s.name AS staff,a.occurred_at AS time,a.action,
    CASE WHEN a.action='assign' THEN COALESCE(allocated.name,'Unassigned') ELSE COALESCE(a.details->>'action',a.details->>'decision') END AS event,b.reference FROM activity a JOIN staff s ON a.agency_id=s.agency_id AND a.actor_id=s.id
    LEFT JOIN staff allocated ON allocated.agency_id=a.agency_id AND allocated.id::text=a.details->>'assigneeId'
    LEFT JOIN bookings b ON b.id=a.target AND b.agency_id=a.agency_id WHERE a.agency_id=$1 ORDER BY a.id DESC LIMIT 50`,
            args,
          )
        ).rows
      : [];
  const asOf = Date.now();
  return {
    ...(actor.role === "owner" &&
      scope !== "export" && { register: await dailyRegister(db, actor, asOf) }),
    actor,
    members,
    settings,
    activity,
    asOf,
    vehicles: vehicles.rows,
    ...records,
    team,
    invites,
  };
}

function requireOwner(actor: Actor) {
  if (actor.role !== "owner") throw new Problem(403, "Only the agency owner can do that.");
}

async function vehicle(db: PoolClient, actor: Actor, id: string) {
  const row = (
    await db.query("SELECT * FROM vehicles WHERE agency_id=$1 AND id=$2 FOR UPDATE", [
      actor.agency,
      id,
    ])
  ).rows[0];
  if (!row) throw new Problem(404, "Vehicle unavailable.");
  return row;
}

export async function existing(db: PoolClient, actor: Actor, input: unknown) {
  const { id, revision } = current.parse(input);
  const row = (
    await db.query("SELECT * FROM bookings WHERE agency_id=$1 AND id=$2 FOR UPDATE", [
      actor.agency,
      id,
    ])
  ).rows[0];
  if (!row) throw new Problem(404, "Booking unavailable.");
  if (row.revision !== revision)
    throw new Problem(409, "This booking has changed. Reopen it to review the latest details.");
  return row;
}

async function reserve(db: PoolClient, actor: Actor, input: unknown, edit: boolean) {
  const data = reservation.parse(input);
  if (!(Date.parse(data.start) < Date.parse(data.end)))
    throw new Problem(422, "Choose an end time after the start.");
  if (Date.parse(data.end) <= Date.now())
    throw new Problem(422, "Select a return time in the future.");
  const before = edit ? await existing(db, actor, input) : null;
  if (before && before.status !== data.status)
    throw new Problem(409, "Only future assignments and holds can be edited here.");
  if (
    before &&
    (await db.query("SELECT 1 FROM completed_assignments WHERE booking_id=$1", [before.id])).rowCount
  )
    throw new Problem(409, "Complete the replacement handover before changing the rental.");
  const terms = data.status === "maintenance" ? null : (data.terms ?? before?.terms ?? null);
  if (data.status !== "quote" && data.alternatives?.length)
    throw new Problem(422, "Only quotes can contain alternatives.");
  if (data.status === "quote" && !terms)
    throw new Problem(422, "Set the price and deposit for this quote.");
  if (before?.terms && terms) {
    const entries = (
      await db.query("SELECT * FROM ledger WHERE booking_id=$1 AND agency_id=$2", [
        before.id,
        actor.agency,
      ])
    ).rows;
    if (entries.length && terms.currency !== before.terms.currency)
      throw new Problem(409, "A payment has already set the currency.");
    validateTotals(entries, terms);
  }
  const settings = before ? null : await settingsFor(db, actor.agency, true);
  if (settings && data.settingsVersion && settings.version !== data.settingsVersion)
    throw new Problem(409, "Agency defaults changed. Reopen the booking to review them.");
  const instructions =
    data.status === "maintenance"
      ? ""
      : (data.instructions ?? before?.instructions ?? settings?.instructions ?? "");
  const car = await vehicle(db, actor, data.vehicleId);
  if (data.status !== "maintenance" && car.needs_clearance)
    throw new Problem(409, "This vehicle needs clearance before booking.");
  if (data.status === "maintenance") requireOwner(actor);
  if (data.status !== "maintenance" && Date.parse(data.start) <= Date.now()) {
    const overdue = await db.query(
      "SELECT 1 FROM bookings WHERE vehicle_id=$1 AND agency_id=$2 AND status='out' AND ends_at<=now()",
      [car.id, actor.agency],
    );
    if (overdue.rowCount) throw new Problem(409, "This car is overdue. Choose another vehicle.");
  }
  const args = [
    actor.agency,
    data.vehicleId,
    data.title,
    data.phone,
    data.start,
    data.end,
    data.status,
    terms,
    instructions,
  ];
  if (before) {
    if (
      before.vehicle_id !== data.vehicleId ||
      before.title !== data.title ||
      before.phone !== data.phone
    ) {
      await db.query(
        "UPDATE inspection_photos SET replaced=true WHERE agency_id=$1 AND booking_id=$2 AND NOT replaced",
        [actor.agency, before.id],
      );
    }
    if (before.title !== data.title || before.phone !== data.phone) {
      await db.query("DELETE FROM trip_grants WHERE agency_id=$1 AND booking_id=$2", [
        actor.agency,
        before.id,
      ]);
    }
    await db.query(
      `UPDATE bookings SET vehicle_id=$2,title=$3,phone=$4,starts_at=$5,ends_at=$6,status=$7,terms=$8,instructions=$9,
      revision=revision+1 WHERE agency_id=$1 AND id=$10`,
      [...args, before.id],
    );
    if (data.status === "quote") {
      const options =
        data.alternatives ??
        (
          await db.query(
            'SELECT vehicle_id AS "vehicleId",terms FROM quote_options WHERE agency_id=$1 AND booking_id=$2 AND revision=$3 ORDER BY choice',
            [actor.agency, before.id, before.revision],
          )
        ).rows;
      await saveOptions(db, actor.agency, before.id, before.revision + 1, data.vehicleId, options);
    }
    return { id: before.id };
  }
  const row = await db.query(
    `INSERT INTO bookings(agency_id,vehicle_id,title,phone,starts_at,ends_at,status,terms,instructions,expires_at)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,CASE WHEN $7::booking_status IN ('hold','quote') THEN now()+interval '24 hours' END)
    RETURNING id`,
    args,
  );
  await saveOptions(db, actor.agency, row.rows[0].id, 1, data.vehicleId, data.alternatives ?? []);
  return { id: row.rows[0].id };
}

async function transition(db: PoolClient, actor: Actor, input: unknown) {
  const { action, replacement } = current
    .extend({
      action: z.enum(["cancel", "confirm", "pickup", "return"]),
      replacement: z.uuid().optional(),
    })
    .parse(input);
  const booking = await existing(db, actor, input);
  if (booking.status === "maintenance") requireOwner(actor);
  let next: Status;
  if (action === "cancel" && ["hold", "quote", "confirmed", "maintenance"].includes(booking.status)) {
    if (
      (await db.query("SELECT 1 FROM completed_assignments WHERE booking_id=$1", [booking.id]))
        .rowCount
    )
      throw new Problem(409, "A rental already in progress cannot be cancelled.");
    next = "cancelled";
  } else if (action === "confirm" && ["quote", "hold"].includes(booking.status)) {
    await confirmOffer(db, booking, selection.parse(input).choice);
    return { id: booking.id };
  } else if (action === "pickup" && booking.status === "confirmed") {
    const car = await vehicle(db, actor, booking.vehicle_id);
    if (car.needs_clearance) throw new Problem(409, "Clear the vehicle before pickup.");
    if (Date.now() < booking.starts_at.getTime() || Date.now() >= booking.ends_at.getTime()) {
      throw new Problem(
        409,
        "Adjust the booking times before handing over outside the agreed period.",
      );
    }
    await inspect(db, actor, booking, "pickup", input);
    next = "out";
  } else if (action === "return" && booking.status === "out") {
    if (replacement) {
      if (replacement === booking.vehicle_id || booking.ends_at.getTime() <= Date.now())
        throw new Problem(409, "Choose a different vehicle within the rental period.");
      z.object({ inspection: z.object({}) }).parse(input);
      const car = await vehicle(db, actor, replacement);
      const used = await db.query(
        "SELECT 1 FROM completed_assignments WHERE booking_id=$1 AND vehicle_id=$2",
        [booking.id, replacement],
      );
      const active = await db.query("SELECT 1 FROM bookings WHERE vehicle_id=$1 AND status='out'", [
        replacement,
      ]);
      if (used.rowCount || active.rowCount || car.needs_clearance)
        throw new Problem(409, "Choose a ready car that has not been used on this rental.");
    }
    await inspect(db, actor, booking, "return", input);
    next = "returned";
    await db.query(
      "UPDATE vehicles SET needs_clearance=true,return_revision=return_revision+1 WHERE agency_id=$1 AND id=$2",
      [actor.agency, booking.vehicle_id],
    );
    if (replacement) {
      await db.query(
        "INSERT INTO completed_assignments(agency_id,booking_id,vehicle_id,starts_at,actor_id) VALUES ($1,$2,$3,$4,$5)",
        [actor.agency, booking.id, booking.vehicle_id, booking.starts_at, actor.id],
      );
      await db.query(
        `UPDATE bookings SET status='confirmed',vehicle_id=$3,starts_at=now(),revision=revision+1
        WHERE agency_id=$1 AND id=$2`,
        [actor.agency, booking.id, replacement],
      );
      return { id: booking.id };
    }
  } else {
    throw new Problem(409, "This action is unavailable for the current booking status.");
  }
  await db.query(
    `UPDATE bookings SET status=$3, revision=revision+1, expires_at=NULL,
    returned_at=CASE WHEN $3::booking_status='returned' THEN now() END WHERE agency_id=$1 AND id=$2`,
    [actor.agency, booking.id, next],
  );
  return { id: booking.id };
}

async function apply(
  db: PoolClient,
  actor: Actor,
  action: string,
  input: unknown,
  photo?: Buffer,
): Promise<Result> {
  switch (action) {
    case "site":
      return saveSite(db, actor, input);
    case "assign": {
      const { assigneeId, handoverVersion } = current
        .extend({ assigneeId: z.uuid().nullable(), handoverVersion: z.number().int().positive() })
        .parse(input);
      if (assigneeId) {
        const member = await db.query(
          "SELECT id FROM staff WHERE agency_id=$1 AND id=$2 AND NOT disabled FOR SHARE",
          [actor.agency, assigneeId],
        );
        if (!member.rowCount) throw new Problem(404, "That team member is unavailable.");
      }
      const booking = await existing(db, actor, input);
      if (
        booking.handover_version !== handoverVersion ||
        !["confirmed", "out"].includes(booking.status)
      )
        throw new Problem(409, "This handover changed. Reopen the booking to check the assignment.");
      if (
        actor.role !== "owner" &&
        (assigneeId
          ? assigneeId !== actor.id || booking.assigned_to
          : booking.assigned_to !== actor.id)
      )
        throw new Problem(
          403,
          "Only the owner can assign another team member or take over their handover.",
        );
      await db.query(
        "UPDATE bookings SET assigned_to=$3,handover_version=handover_version+1 WHERE agency_id=$1 AND id=$2",
        [actor.agency, booking.id, assigneeId],
      );
      return { id: booking.id };
    }
    case "settings": {
      requireOwner(actor);
      const values = z
        .object({
          guided: z.boolean(),
          version: z.number().int().positive(),
          turnaround: z.number().int().min(0).max(1440),
          instructions: z.string().trim().max(500),
          currency: z.enum(currencyCodes),
        })
        .parse(input);
      const changed = await db.query(
        `UPDATE agencies SET currency=$3,instructions=$4,turnaround=$5,guided=$6,settings_version=settings_version+1
        WHERE id=$1 AND settings_version=$2`,
        [
          actor.agency,
          values.version,
          values.currency,
          values.instructions,
          values.turnaround,
          values.guided,
        ],
      );
      if (!changed.rowCount)
        throw new Problem(
          409,
          "Another window changed these defaults. Reopen settings to review them.",
        );
      return {};
    }
    case "extend": {
      const row = await existing(db, actor, input);
      const { end, extra } = z
        .object({
          end: z.iso.datetime({ offset: true }),
          extra: z.number().int().min(0).max(999999999),
        })
        .parse(input);
      const waitingForReplacement =
        row.status === "confirmed" &&
        (await db.query("SELECT 1 FROM completed_assignments WHERE booking_id=$1", [row.id]))
          .rowCount;
      if (
        (row.status !== "out" && !waitingForReplacement) ||
        Date.parse(end) <= Math.max(row.ends_at.getTime(), Date.now())
      )
        throw new Problem(409, "Choose a later return time for an active rental.");
      if (extra && !row.terms) throw new Problem(409, "Set the original price before adding a fee.");
      const terms = row.terms
        ? pricing.parse({ ...row.terms, rental: row.terms.rental + extra })
        : null;
      await db.query(
        "UPDATE bookings SET ends_at=$3,terms=$4,revision=revision+1 WHERE agency_id=$1 AND id=$2",
        [actor.agency, row.id, end, terms],
      );
      return { id: row.id };
    }
    case "import":
      return transfer(db, actor, input, true);
    case "export": {
      requireOwner(actor);
      const { bookings, vehicles, activity } = await workspace(db, actor, "export");
      return { archive: { bookings, vehicles, activity } };
    }
    case "decide":
      return decideChange(db, actor, await existing(db, actor, input), input);
    case "share":
    case "unshare":
    case "reply":
      return sharing(db, actor, await existing(db, actor, input), action, input);
    case "terms": {
      const row = await existing(db, actor, input);
      if (
        row.service ||
        row.terms ||
        !["confirmed", "out", "returned", "cancelled"].includes(row.status)
      )
        throw new Problem(409, "Review the existing booking terms.");
      const { terms } = z.object({ terms: pricing }).parse(input);
      await db.query(
        "UPDATE bookings SET terms=$1,revision=revision+1 WHERE agency_id=$2 AND id=$3",
        [terms, actor.agency, row.id],
      );
      return { id: row.id };
    }
    case "money":
      return postMoney(db, actor, await existing(db, actor, input), input);
    case "bookings":
    case "reschedule":
      return reserve(db, actor, input, action === "reschedule");
    case "transition":
      return transition(db, actor, input);
    case "clearance": {
      const { id, revision } = current.parse(input);
      const car = await vehicle(db, actor, id);
      if (revision !== car.return_revision)
        throw new Problem(409, "A newer return needs review. Reopen this vehicle.");
      if (!car.needs_clearance) throw new Problem(409, "This vehicle has already been cleared.");
      await db.query("UPDATE vehicles SET needs_clearance=false WHERE agency_id=$1 AND id=$2", [
        actor.agency,
        id,
      ]);
      return { id };
    }
    case "vehicles": {
      requireOwner(actor);
      const { model, plate, category } = z
        .object({ model: label, plate: label.max(24), category: label.max(30) })
        .parse(input);
      const result = await db.query(
        "INSERT INTO vehicles(agency_id,model,plate,category) VALUES ($1,$2,$3,$4) RETURNING id",
        [actor.agency, model, plate.toUpperCase().replace(/\s+/g, " "), category],
      );
      const id = result.rows[0].id;
      if (photo) await setVehiclePhoto(db, actor.agency, id, null, photo);
      return { id };
    }
    case "vehicle-photo": {
      requireOwner(actor);
      const {
        vehicleId,
        previous,
        action: mode,
      } = z
        .object({
          vehicleId: z.uuid(),
          previous: z.uuid().nullable(),
          action: z.enum(["replace", "remove"]),
        })
        .parse(input);
      if ((mode === "replace") !== !!photo)
        throw new Problem(422, "Use a valid JPEG, PNG or WebP photo.");
      await vehicle(db, actor, vehicleId);
      await setVehiclePhoto(db, actor.agency, vehicleId, previous, photo);
      return { id: vehicleId };
    }
    case "catalogue-copy": {
      requireOwner(actor);
      const { vehicleId, photoId } = z
        .object({ vehicleId: z.uuid(), photoId: z.uuid() })
        .parse(input);
      return uploadCatalogueImage(db, actor, vehicleId, { photoId });
    }
    case "invite": {
      requireOwner(actor);
      const address = z.object({ email }).parse(input).email;
      const token = randomBytes(32).toString("hex");
      await db.query(
        `INSERT INTO invites(agency_id,email,token_hash) VALUES ($1,$2,$3)
        ON CONFLICT (agency_id,email) DO UPDATE SET token_hash=$3,expires_at=now()+interval '48 hours'`,
        [actor.agency, address, digest(token)],
      );
      return { token };
    }
    case "revoke-invite": {
      requireOwner(actor);
      const address = z.object({ email }).parse(input).email;
      await db.query("DELETE FROM invites WHERE agency_id=$1 AND email=$2", [actor.agency, address]);
      return {};
    }
    case "disable": {
      requireOwner(actor);
      const { id } = z.object({ id: z.uuid() }).parse(input);
      const result = await db.query(
        `UPDATE staff SET disabled=true,recovery_hash=NULL,recovery_created=NULL WHERE agency_id=$1 AND id=$2
        AND role='employee' AND NOT disabled`,
        [actor.agency, id],
      );
      if (!result.rowCount) throw new Problem(404, "Employee unavailable.");
      await db.query(
        "UPDATE bookings SET assigned_to=NULL,handover_version=handover_version+1 WHERE agency_id=$1 AND assigned_to=$2",
        [actor.agency, id],
      );
      await db.query("DELETE FROM sessions WHERE staff_id=$1", [id]);
      return { id };
    }
    default:
      throw new Problem(404, "Unknown action.");
  }
}

// The unique booking exclusion remains the final concurrency guard across all writers.
export async function execute(
  db: PoolClient,
  actor: Actor,
  action: string,
  input: unknown,
  key: string,
  photo?: Buffer,
): Promise<Result> {
  z.uuid().parse(key);
  if (action === "import-preview") {
    await expireHolds(db, actor.agency);
    return transfer(db, actor, input, false);
  }
  const fingerprint = digest(
    JSON.stringify(photo ? [action, input, digest(photo)] : [action, input]),
  );
  await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [actor.id + key]);
  const prior = (
    await db.query("SELECT * FROM commands WHERE actor_id=$1 AND key=$2", [actor.id, key])
  ).rows[0];
  if (prior) {
    if (prior.fingerprint !== fingerprint)
      throw new Problem(409, "This request ID has already been used.");
    if (action === "invite" || action === "share")
      throw new Problem(409, "This link was issued. Generate a new link to replace it.");
    if (action === "export") return apply(db, actor, action, input);
    return prior.response;
  }
  await expireHolds(db, actor.agency);
  let result: Result;
  try {
    result = await apply(db, actor, action, input, photo);
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === "23P01")
      throw new Problem(409, "This car is already reserved. Choose another car or change the dates.");
    if (code === "23505" && action === "site")
      throw new Problem(409, "Cette adresse est déjà utilisée. Choisissez-en une autre.");
    if (code === "23505")
      throw new Problem(
        409,
        action === "vehicles"
          ? "That plate is already in your fleet."
          : "This car is still out on rent.",
      );
    throw error;
  }
  const audit = z
    .object({
      vehicleId: z.uuid().optional(),
      status: z.string().optional(),
      revision: z.number().optional(),
      action: z.string().optional(),
      decision: z.string().optional(),
      assigneeId: z.uuid().nullable().optional(),
      start: z.string().optional(),
      end: z.string().optional(),
    })
    .parse(input);
  await db.query(
    "INSERT INTO activity(agency_id,actor_id,action,target,details) VALUES ($1,$2,$3,$4,$5)",
    [actor.agency, actor.id, action, result.id ?? actor.agency, audit],
  );
  await db.query("INSERT INTO commands(actor_id,key,fingerprint,response) VALUES ($1,$2,$3,$4)", [
    actor.id,
    key,
    fingerprint,
    { id: result.id },
  ]);
  return result;
}
