import sharp from "sharp";
import { createHash } from "node:crypto";
import type { PoolClient } from "pg";
import { z } from "zod";
import { Problem } from "./problem";
import { angles, type Actor } from "./types";

const currentEvidence = `COALESCE((SELECT json_agg(json_build_object('id',i.id,'reviewedAt',r.reviewed_at,'agreementRevision',r.agreement_revision,'phase',i.phase,'recordedAt',i.recorded_at,
   'notes',i.notes,'odometer',i.odometer,'exception',i.exception,'fuel',i.fuel) ORDER BY i.recorded_at)
   FROM inspections i LEFT JOIN inspection_reviews r ON r.agency_id=i.agency_id AND r.booking_id=i.booking_id AND r.inspection_id=i.id
   WHERE i.agency_id=b.agency_id AND i.booking_id=b.id AND i.vehicle_id=b.vehicle_id),'[]') AS inspections,
   COALESCE((SELECT json_agg(json_build_object('id',p.id,'phase',p.phase,'angle',p.angle,'takenAt',p.taken_at))
   FROM inspection_photos p WHERE p.agency_id=b.agency_id AND p.booking_id=b.id AND p.vehicle_id=b.vehicle_id
   AND NOT p.replaced),'[]') AS photos`;

export const evidenceSql = `${currentEvidence},
 COALESCE((SELECT json_agg(previous_car ORDER BY previous_car.start) FROM (
    SELECT v.id AS "vehicleId", v.model, v.plate, closed.starts_at AS start, closed.ended_at AS "end",
      ${currentEvidence.replaceAll("b.id", "closed.booking_id").replaceAll("b.agency_id", "closed.agency_id").replaceAll("b.vehicle_id", "closed.vehicle_id")}
    FROM completed_assignments closed JOIN vehicles v ON v.agency_id=closed.agency_id AND v.id=closed.vehicle_id
    WHERE closed.booking_id=b.id AND closed.agency_id=b.agency_id
  ) previous_car),'[]') AS previous`;

const slot = z.object({
  bookingId: z.uuid(),
  vehicleId: z.uuid(),
  phase: z.enum(["pickup", "return"]),
  angle: z.enum(angles),
  revision: z.number().int().positive(),
  previous: z.uuid().nullable(),
  key: z.uuid(),
});

export async function upload(db: PoolClient, actor: Actor, input: unknown, bytes: Buffer) {
  const data = slot.parse(input);
  const booking = (
    await db.query("SELECT * FROM bookings WHERE agency_id=$1 AND id=$2 FOR UPDATE", [
      actor.agency,
      data.bookingId,
    ])
  ).rows[0];
  if (!booking) throw new Problem(404, "Booking unavailable.");
  const params = [actor.agency, data.bookingId, data.vehicleId, data.phase, data.angle];
  const prior = (
    await db.query(
      `SELECT id,source_hash FROM inspection_photos
    WHERE agency_id=$1 AND booking_id=$2 AND vehicle_id=$3 AND phase=$4 AND angle=$5 AND NOT replaced`,
      params,
    )
  ).rows[0];
  const hash = createHash("sha256").update(bytes).digest("hex");
  if (prior?.id === data.key && prior.source_hash === hash) return { id: prior.id as string };
  if (
    booking.revision !== data.revision ||
    booking.vehicle_id !== data.vehicleId ||
    (prior?.id ?? null) !== data.previous ||
    booking.status !== (data.phase === "pickup" ? "confirmed" : "out")
  ) {
    throw new Problem(409, "The assignment or photo changed. Review this booking again.");
  }
  if (!bytes.length || bytes.length > 8 * 1024 * 1024)
    throw new Problem(413, "Choose a photo up to 8 MB.");
  let preview: Buffer;
  try {
    const image = sharp(bytes, { limitInputPixels: 42000000, failOn: "error" });
    const meta = await image.metadata();
    if (!["png", "jpeg", "webp"].includes(meta.format) || (meta.pages ?? 1) > 1) throw new Error();
    preview = await image
      .rotate()
      .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 86 })
      .toBuffer();
  } catch {
    throw new Problem(422, "Use a valid JPEG, PNG or WebP photo.");
  }
  if (prior) await db.query("UPDATE inspection_photos SET replaced=true WHERE id=$1", [prior.id]);
  const result = await db.query(
    `INSERT INTO inspection_photos(agency_id,booking_id,vehicle_id,phase,angle,id,actor_id,source_hash,original,preview)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT(id) DO NOTHING`,
    [...params, data.key, actor.id, hash, bytes, preview],
  );
  if (!result.rowCount) throw new Problem(409, "This upload reference is already assigned.");
  return { id: data.key };
}

export async function readPhoto(db: PoolClient, agency: string, id: string, bookingId?: string) {
  const row = (
    await db.query(
      `SELECT preview FROM inspection_photos p
    WHERE p.agency_id=$1 AND p.id=$2 AND NOT replaced AND
    ($3::uuid IS NULL OR (p.booking_id=$3 AND EXISTS(SELECT 1 FROM inspections i
    WHERE i.agency_id=p.agency_id AND i.booking_id=p.booking_id AND i.vehicle_id=p.vehicle_id AND i.phase=p.phase)))`,
      [agency, z.uuid().parse(id), bookingId ?? null],
    )
  ).rows[0];
  if (!row) throw new Problem(404, "Photo unavailable.");
  return new Uint8Array(row.preview);
}

const condition = z.object({
  odometer: z.number().int().min(0).max(9999999),
  fuel: z.number().int().min(0).max(100),
  notes: z.string().trim().max(500),
  exception: z.string().trim().max(240),
  photos: z.array(z.uuid()).max(6),
});
export async function inspect(
  db: PoolClient,
  actor: Actor,
  booking: { id: string; vehicle_id: string },
  phase: "pickup" | "return",
  input: unknown,
) {
  const args = [actor.agency, booking.id, booking.vehicle_id, phase];
  const slots = (
    await db.query(
      `SELECT id,angle FROM inspection_photos
    WHERE agency_id=$1 AND booking_id=$2 AND vehicle_id=$3 AND phase=$4 AND NOT replaced`,
      args,
    )
  ).rows;
  const opening = (
    await db.query(
      `SELECT odometer FROM inspections
    WHERE agency_id=$1 AND booking_id=$2 AND vehicle_id=$3 AND phase='pickup'`,
      args.slice(0, 3),
    )
  ).rows[0];
  const { inspection } = z.object({ inspection: condition.optional() }).parse(input);
  const { guided } = (
    await db.query("SELECT guided FROM agencies WHERE id=$1 FOR SHARE", [actor.agency])
  ).rows[0];
  if (!inspection) {
    if (guided) throw new Problem(409, "Agency policy requires a guided inspection.");
    const replacement = await db.query(
      "SELECT 1 FROM completed_assignments WHERE agency_id=$1 AND booking_id=$2",
      args.slice(0, 2),
    );
    if (slots.length || opening || replacement.rowCount)
      throw new Problem(409, "Complete the inspection before recording the handover.");
    return;
  }
  const { photos, notes, exception, odometer, fuel } = inspection;
  if (slots.length !== photos.length || slots.some((s) => !photos.includes(s.id)))
    throw new Problem(409, "Photo selection has changed. Review the saved angles.");
  const incomplete = angles.slice(0, 4).some((a) => !slots.some((s) => s.angle === a));
  if (incomplete && guided && actor.role !== "owner")
    throw new Problem(
      403,
      "Capture all four exterior angles or ask the owner to document an exception.",
    );
  if (incomplete && !exception)
    throw new Problem(422, "Capture the four exterior angles or explain the missing photos.");
  if (opening && odometer < opening.odometer)
    throw new Problem(422, "Return mileage must be at least the pickup mileage.");
  await db.query(
    `INSERT INTO inspections(agency_id,booking_id,vehicle_id,phase,actor_id,odometer,fuel,notes,exception)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [...args, actor.id, odometer, fuel, notes, exception],
  );
}
