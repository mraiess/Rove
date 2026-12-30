import { z } from "zod";
import type { PoolClient } from "pg";
import type { Actor } from "./types";
import { Problem } from "./problem";

type Rental = {
  id: string;
  agency_id: string;
  status: string;
  revision: number;
  starts_at: Date;
  ends_at: Date;
};
const proposal = z.object({
  key: z.uuid(),
  revision: z.number().int().positive(),
  message: z.string().trim().min(1).max(500),
  change: z.enum(["pickup", "extension"]),
  desired: z.iso.datetime({ offset: true }),
});

// Both customer authorization and staff revision checks lock the rental before entering this module.
async function agreement(db: PoolClient, booking: Rental) {
  const result = await db.query(
    `SELECT max(revision) AS revision FROM agreements WHERE agency_id=$1 AND booking_id=$2`,
    [booking.agency_id, booking.id],
  );
  return result.rows[0].revision as number;
}

async function validateTime(db: PoolClient, b: Rental, kind: string, desired: Date) {
  if (kind === "extension" && b.status === "out" && desired.getTime() > Math.max(Date.now(), +b.ends_at))
    return;
  if (
    kind === "pickup" &&
    b.status === "confirmed" &&
    desired.getTime() > Math.max(Date.now(), +b.starts_at) &&
    desired < b.ends_at
  ) {
    const previous = await db.query(
      "SELECT 1 FROM completed_assignments WHERE agency_id=$1 AND booking_id=$2",
      [b.agency_id, b.id],
    );
    if (!previous.rowCount) return;
  }
  throw new Problem(409, "That time no longer fits this rental. Refresh the trip and check the dates.");
}

export async function requestChange(db: PoolClient, booking: Rental, input: unknown) {
  const { change, desired, key, message, revision } = proposal.parse(input);
  const args = [booking.agency_id, booking.id];
  const prior = (
    await db.query(
      `SELECT change_kind,desired,message FROM trip_requests
    WHERE agency_id=$1 AND booking_id=$2 AND request_key=$3`,
      [...args, key],
    )
  ).rows[0];
  if (prior) {
    if (
      prior.change_kind === change &&
      prior.message === message &&
      +prior.desired === Date.parse(desired)
    )
      return;
    throw new Problem(409, "The request reference has already been used.");
  }
  if (booking.revision !== revision)
    throw new Problem(409, "Refresh your trip before requesting a different time.");
  await validateTime(db, booking, change, new Date(desired));
  const result = await db.query(
    `INSERT INTO trip_requests(agency_id,booking_id,request_key,message,change_kind,desired,based_on)
    VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING`,
    [...args, key, message, change, desired, await agreement(db, booking)],
  );
  if (!result.rowCount)
    throw new Problem(409, "A time change is already pending. Refresh your trip to review it.");
}

export async function withdrawChange(db: PoolClient, booking: Rental, input: unknown) {
  const { requestId } = z.object({ requestId: z.uuid() }).parse(input);
  const result = await db.query(
    `UPDATE trip_requests SET decision='withdrawn',replied_at=COALESCE(replied_at,now())
    WHERE agency_id=$1 AND booking_id=$2 AND id=$3 AND change_kind IS NOT NULL
    AND (decision IS NULL OR decision='withdrawn')`,
    [booking.agency_id, booking.id, requestId],
  );
  if (!result.rowCount) throw new Problem(409, "This change is no longer pending. Refresh your trip.");
}

export async function decideChange(db: PoolClient, actor: Actor, booking: Rental, input: unknown) {
  const { requestId, decision, answer } = z
    .object({
      requestId: z.uuid(),
      decision: z.enum(["approved", "declined"]),
      answer: z.string().trim().min(1).max(500),
    })
    .parse(input);
  const args = [actor.agency, booking.id, requestId];
  const request = (
    await db.query(
      `SELECT desired,based_on,change_kind FROM trip_requests
      WHERE agency_id=$1 AND booking_id=$2 AND id=$3 AND change_kind IS NOT NULL AND decision IS NULL FOR UPDATE`,
      args,
    )
  ).rows[0];
  if (!request) throw new Problem(409, "This change is no longer pending.");
  const approved = decision === "approved";
  if (approved) {
    if ((await agreement(db, booking)) !== request.based_on)
      throw new Problem(
        409,
        "The agreement changed. Decline this request and have the customer review the new dates.",
      );
    await validateTime(db, booking, request.change_kind, request.desired);
    const pickup = request.change_kind === "pickup";
    // A single transaction changes the schedule and records the decision. The exclusion constraint
    // checks other rentals and turnaround. Only direct staff extensions can add an agreed fee.
    await db.query(
      `UPDATE bookings SET starts_at=$3,ends_at=$4,revision=revision+1
      WHERE agency_id=$1 AND id=$2`,
      [
        actor.agency,
        booking.id,
        pickup ? request.desired : booking.starts_at,
        pickup ? booking.ends_at : request.desired,
      ],
    );
  }
  await db.query(
    `UPDATE trip_requests SET answer=$4,decision=$5,responder=$6,replied_at=now(),result_revision=$7
    WHERE agency_id=$1 AND booking_id=$2 AND id=$3`,
    [...args, answer, decision, actor.id, approved ? booking.revision + 1 : null],
  );
  return { id: booking.id };
}
