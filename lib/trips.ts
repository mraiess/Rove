import { requestChange, withdrawChange } from "./changes";
import { transaction, pool } from "./db";
import { evidenceSql } from "./evidence";
import { randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { z } from "zod";
import { Problem, digest } from "./problem";
import type { Actor, Trip, Result } from "./types";
import { ledgerSql } from "./accounts";
import { confirmOffer, selection, tripOptions, publishedPhoto } from "./offers";

export const requestsSql = `SELECT r.id,r.message,r.sent_at AS "sentAt",r.answer,r.replied_at AS "repliedAt",
  r.change_kind AS change,r.desired,r.decision,r.result_revision AS "resultRevision",
  r.inspection_id AS "inspectionId",initcap(i.phase)||' inspection · '||car.plate AS subject FROM trip_requests r
  LEFT JOIN inspections i ON i.id=r.inspection_id AND i.booking_id=r.booking_id AND i.agency_id=r.agency_id
  LEFT JOIN vehicles car ON i.vehicle_id=car.id AND i.agency_id=car.agency_id
  WHERE r.agency_id=b.agency_id AND r.booking_id=b.id ORDER BY sent_at DESC`;

export async function sharing(
  db: PoolClient,
  actor: Actor,
  booking: { id: string; service: boolean },
  action: string,
  input: unknown,
): Promise<Result> {
  const { id } = booking;
  if (booking.service) throw new Problem(409, "Only customer rentals can be shared.");
  if (action === "reply") {
    const { requestId, answer } = z
      .object({ requestId: z.uuid(), answer: z.string().trim().min(1).max(500) })
      .parse(input);
    const changed = await db.query(
      "UPDATE trip_requests SET answer=$1,responder=$2,replied_at=now() WHERE id=$3 AND booking_id=$4 AND agency_id=$5 AND answer IS NULL AND change_kind IS NULL",
      [answer, actor.id, requestId, id, actor.agency],
    );
    if (!changed.rowCount) throw new Problem(409, "This request is no longer open.");
    return { id };
  }
  await db.query("DELETE FROM trip_grants WHERE agency_id=$1 AND booking_id=$2", [actor.agency, id]);
  if (action === "unshare") return { id };
  const token = randomBytes(32).toString("hex");
  const code = randomBytes(5).toString("hex").toUpperCase();
  await db.query(
    "INSERT INTO trip_grants(agency_id,booking_id,token_hash,code_hash) VALUES ($1,$2,$3,$4)",
    [actor.agency, id, digest(token), digest(token + code)],
  );
  return { id, token, code };
}

const credentials = z.object({ token: z.string().length(64), code: z.string().trim().max(20) });
const denied = "Check the code or ask the agency for a fresh link.";
const paused = "Too many incorrect codes. Wait ten minutes or ask the agency for a new link.";
class WrongTripCode extends Problem {
  constructor(readonly grantHash: string) {
    super(403, denied);
  }
}

// Commit the counter only after the rejected request rolls back and releases
// its connection. A replaced or expired token cannot affect a new link.
export async function tripTransaction<T>(work: (db: PoolClient) => Promise<T>) {
  try {
    return await transaction(work);
  } catch (err) {
    if (err instanceof WrongTripCode) {
      const { rows } = await pool().query(
        `UPDATE trip_grants
          SET failures=CASE WHEN failed_since>now()-interval '10 minutes'
            THEN LEAST(failures+1,10) ELSE 1 END,
          failed_since=CASE WHEN failed_since>now()-interval '10 minutes'
            THEN failed_since ELSE now() END
          WHERE token_hash=$1 AND expires_at>now()
          RETURNING failures`,
        [err.grantHash],
      );
      if (rows[0]?.failures === 10) throw new Problem(429, paused);
    }
    throw err;
  }
}

export async function authorizeTrip(db: PoolClient, input: unknown) {
  const { token, code } = credentials.parse(input);
  const credentialsHash = [digest(token), digest(token + code.toUpperCase())];
  const grant = (
    await db.query(
      `SELECT booking_id,agency_id,code_hash=$2 AS accepted,
      failures>=10 AND failed_since>now()-interval '10 minutes' AS paused
      FROM trip_grants WHERE token_hash=$1 AND expires_at>now()`,
      credentialsHash,
    )
  ).rows[0];
  if (!grant) throw new Problem(403, denied);
  if (grant.paused) throw new Problem(429, paused);
  if (!grant.accepted) throw new WrongTripCode(credentialsHash[0]);
  const booking = (
    await db.query("SELECT * FROM bookings WHERE agency_id=$1 AND id=$2 FOR UPDATE", [
      grant.agency_id,
      grant.booking_id,
    ])
  ).rows[0];
  const valid = await db.query(
    `SELECT failures>=10 AND failed_since>clock_timestamp()-interval '10 minutes' AS paused
      FROM trip_grants WHERE token_hash=$1 AND code_hash=$2 AND expires_at>clock_timestamp() FOR SHARE`,
    credentialsHash,
  );
  if (!valid.rowCount) throw new Problem(403, "The link has expired or been replaced.");
  if (valid.rows[0].paused) throw new Problem(429, paused);
  return booking;
}

export async function customer(db: PoolClient, input: unknown): Promise<Trip> {
  const booking = await authorizeTrip(db, input);
  const args = [booking.agency_id, booking.id];
  const { action } = z
    .object({
      action: z
        .enum(["view", "accept", "request", "acknowledge", "change", "withdraw"])
        .default("view"),
    })
    .parse(input);
  if (action === "change") await requestChange(db, booking, input);
  if (action === "withdraw") await withdrawChange(db, booking, input);
  if (action === "accept") {
    const { revision, choice } = selection
      .extend({ revision: z.number().int().positive() })
      .parse(input);
    const already = await db.query(
      "SELECT choice FROM trip_acceptances WHERE agency_id=$1 AND booking_id=$2 AND revision=$3",
      [...args, revision],
    );
    if (already.rowCount && already.rows[0].choice !== choice)
      throw new Problem(409, "Another option was accepted. Refresh your trip.");
    if (!already.rowCount) {
      if (
        booking.revision !== revision ||
        !["quote", "hold"].includes(booking.status) ||
        !booking.terms
      )
        throw new Problem(409, "The offer has changed. Refresh your trip and review the new terms.");
      await confirmOffer(db, booking, choice);
      await db.query(
        "INSERT INTO trip_acceptances(agency_id,booking_id,revision,choice) VALUES ($1,$2,$3,$4)",
        [...args, revision, choice],
      );
    }
  }
  if (action === "acknowledge" || action === "request") {
    const { inspectionId } = z.object({ inspectionId: z.uuid().optional() }).parse(input);
    if (inspectionId || action === "acknowledge") {
      const check = await db.query(
        "SELECT 1 FROM inspections WHERE agency_id=$1 AND booking_id=$2 AND id=$3",
        [...args, inspectionId],
      );
      if (!check.rowCount) throw new Problem(404, "Inspection unavailable.");
      if (action === "acknowledge") {
        const { revision } = z.object({ revision: z.number().int().positive() }).parse(input);
        if (revision !== booking.revision)
          throw new Problem(409, "Refresh your trip to review the latest agreement.");
        await db.query(
          `INSERT INTO inspection_reviews(agency_id,booking_id,inspection_id,agreement_revision)
          SELECT agency_id,booking_id,$3,max(revision) FROM agreements
          WHERE agency_id=$1 AND booking_id=$2 GROUP BY agency_id,booking_id
          ON CONFLICT(inspection_id) DO NOTHING`,
          [...args, inspectionId],
        );
      }
    }
  }
  if (action === "request") {
    const { key, message, inspectionId } = z
      .object({
        inspectionId: z.uuid().optional(),
        key: z.uuid(),
        message: z.string().trim().min(1).max(500),
      })
      .parse(input);
    const saved = await db.query(
      `INSERT INTO trip_requests(agency_id,booking_id,request_key,message,inspection_id)
      VALUES($1,$2,$3,$4,$5) ON CONFLICT (booking_id,request_key) DO UPDATE SET message=excluded.message
      WHERE trip_requests.change_kind IS NULL AND trip_requests.message=excluded.message AND trip_requests.inspection_id IS NOT DISTINCT FROM excluded.inspection_id`,
      [...args, key, message, inspectionId],
    );
    if (!saved.rowCount) throw new Problem(409, "Request already submitted.");
  }
  const row = (
    await db.query(
      `SELECT a.name AS company,a.zone,v.model,v.plate,v.picture,${publishedPhoto("v")} AS "catalogueImage",${tripOptions} AS alternatives,${evidenceSql},
    json_build_object('instructions',b.instructions,'revision',b.revision,'reference',b.reference,'status',b.status,
       'start',b.starts_at,'end',b.ends_at,'expires',b.expires_at,'returned',b.returned_at,'terms',b.terms) AS booking,
    COALESCE((SELECT json_agg(q) FROM (${requestsSql}) q),'[]') AS requests,
    COALESCE((SELECT json_agg(e) FROM (${ledgerSql}) e),'[]') AS ledger
    FROM bookings b JOIN agencies a ON a.id=b.agency_id JOIN vehicles v ON v.agency_id=b.agency_id AND v.id=b.vehicle_id
    WHERE b.agency_id=$1 AND b.id=$2`,
      args,
    )
  ).rows[0] as Trip;
  if (row.booking.expires && Date.parse(row.booking.expires) <= Date.now())
    row.booking.status = "expired";
  row.photos = row.photos.filter((photo) => row.inspections.some((i) => i.phase === photo.phase));
  row.ledger = row.ledger.map((e) => ({
    ...e,
    staff: "",
    note: ["review", "approve", "decline", "reverse"].includes(e.kind) ? e.note : "",
  }));
  return row;
}
