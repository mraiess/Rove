import type { PoolClient } from "pg";
import { z } from "zod";
import { pricing } from "./accounts";
import { ensureBookable } from "./availability";
import { Problem } from "./problem";
import type { Alternative } from "./types";
import type { Terms } from "./money";

export const alternatives = z.array(z.object({ vehicleId: z.uuid(), terms: pricing })).max(3);
export const selection = z.object({ choice: z.number().int().min(0).max(3).default(0) });

export const staffOptions = (alias: "a" | "b") => `COALESCE((SELECT json_agg(json_build_object(
  'vehicleId',o.vehicle_id,'terms',o.terms) ORDER BY o.choice) FROM quote_options o
  WHERE o.agency_id=${alias}.agency_id AND o.booking_id=b.id AND o.revision=${alias}.revision),'[]')`;
// The customer may see only a copy the owner has already published.
export const publishedPhoto = (car: "v" | "c") => `(SELECT '/agences/' || s.slug || '/photos/' || p.id
  FROM catalogue_images p JOIN agency_sites s ON s.agency_id=p.agency_id
  WHERE p.agency_id=${car}.agency_id AND p.vehicle_id=${car}.id AND s.published
  AND (s.profile->'offers') @> jsonb_build_array(jsonb_build_object('photo',p.id,'vehicle',p.vehicle_id)) LIMIT 1)`;
export const tripOptions = `COALESCE((SELECT json_agg(json_build_object(
  'model',c.model,'plate',c.plate,'picture',c.picture,'catalogueImage',${publishedPhoto("c")},'terms',o.terms) ORDER BY o.choice)
  FROM quote_options o JOIN vehicles c ON c.id=o.vehicle_id AND c.agency_id=o.agency_id
  WHERE o.agency_id=b.agency_id AND o.booking_id=b.id AND o.revision=b.revision),'[]')`;

export async function saveOptions(
  db: PoolClient,
  agency: string,
  id: string,
  revision: number,
  primary: string,
  options: Alternative[],
) {
  const ids = options.map((o) => o.vehicleId);
  if (!ids.length) return;
  if (new Set([...ids, primary]).size !== ids.length + 1)
    throw new Problem(422, "Choose different vehicles for each option.");
  const vehicles = await db.query(
    "SELECT id FROM vehicles WHERE agency_id=$1 AND id=ANY($2::uuid[]) AND NOT needs_clearance",
    [agency, ids],
  );
  if (vehicles.rowCount !== ids.length)
    throw new Problem(409, "One of the alternatives is unavailable. Check the vehicle list.");
  for (const [index, option] of options.entries()) {
    await db.query(
      `INSERT INTO quote_options(agency_id,booking_id,revision,choice,vehicle_id,terms)
      VALUES($1,$2,$3,$4,$5,$6)`,
      [agency, id, revision, index + 1, option.vehicleId, option.terms],
    );
  }
}

type Offer = {
  agency_id: string;
  id: string;
  vehicle_id: string;
  terms: Terms | null;
  starts_at: Date;
  ends_at: Date;
  expires_at: Date;
  revision: number;
};
export async function confirmOffer(db: PoolClient, booking: Offer, choice: number) {
  const args = [booking.agency_id, booking.id, booking.revision, choice];
  const selected =
    choice === 0
      ? booking
      : (
          await db.query(
            `SELECT vehicle_id,terms FROM quote_options
    WHERE agency_id=$1 AND booking_id=$2 AND revision=$3 AND choice=$4`,
            args,
          )
        ).rows[0];
  if (!selected) throw new Problem(409, "This option is unavailable. Review the current offer.");
  // A trip can be opened without an active staff workspace to expire other holds.
  await db.query(
    `UPDATE bookings SET status='expired',revision=revision+1 WHERE agency_id=$1 AND vehicle_id=$2
    AND status='hold' AND expires_at<=now() AND id<>$3`,
    [booking.agency_id, selected.vehicle_id, booking.id],
  );
  await ensureBookable(db, booking.agency_id, { ...booking, vehicle_id: selected.vehicle_id });
  try {
    await db.query(
      `UPDATE bookings SET vehicle_id=$3,terms=$4,status='confirmed',revision=revision+1,expires_at=NULL
      WHERE agency_id=$1 AND id=$2`,
      [booking.agency_id, booking.id, selected.vehicle_id, selected.terms],
    );
  } catch (error) {
    if ((error as { code?: string }).code === "23P01")
      throw new Problem(
        409,
        "This car is no longer available. Choose another option or contact the agency.",
      );
    throw error;
  }
}
