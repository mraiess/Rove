import type { PoolClient } from "pg";
import { Problem } from "./problem";
export async function ensureBookable(
  db: PoolClient,
  agency: string,
  booking: { vehicle_id: string; starts_at: Date; ends_at: Date; expires_at: Date },
) {
  const car = (
    await db.query("SELECT needs_clearance FROM vehicles WHERE agency_id=$1 AND id=$2 FOR UPDATE", [
      agency,
      booking.vehicle_id,
    ])
  ).rows[0];
  const overdue = await db.query(
    "SELECT 1 FROM bookings WHERE agency_id=$1 AND vehicle_id=$2 AND status='out' AND ends_at<=now()",
    [agency, booking.vehicle_id],
  );
  if (!car || car.needs_clearance || (overdue.rowCount && booking.starts_at.getTime() <= Date.now()))
    throw new Problem(409, "The vehicle needs review before confirmation.");
  if (booking.ends_at.getTime() <= Date.now() || booking.expires_at.getTime() <= Date.now())
    throw new Problem(409, "This offer has expired.");
}

import type { Settings } from "./types";
export async function settingsFor(db: PoolClient, agency: string, lock = false): Promise<Settings> {
  const result = await db.query(
    "SELECT settings_version AS version,turnaround,currency,instructions,guided FROM agencies WHERE id=$1" +
      (lock ? " FOR SHARE" : ""),
    [agency],
  );
  return result.rows[0];
}
