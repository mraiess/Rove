import type { PoolClient } from "pg";
import sharp from "sharp";
import { z } from "zod";
import { Problem } from "./problem";

export async function vehicleJpeg(bytes: Buffer) {
  if (bytes.length > 8388608) throw new Problem(413, "Choose a photo up to 8 MB.");
  try {
    const source = sharp(bytes, { limitInputPixels: 42000000, failOn: "error" });
    const meta = await source.metadata();
    if (!["jpeg", "webp", "png"].includes(meta.format) || (meta.pages ?? 1) !== 1) throw new Error();
    // Apply EXIF orientation before dropping metadata, including GPS.
    return await source
      .rotate()
      .resize({ width: 1300, height: 1000, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 86 })
      .toBuffer();
  } catch {
    throw new Problem(422, "Use a valid JPEG, PNG or WebP photo.");
  }
}

// The caller holds a vehicle row lock, or just inserted the vehicle, in this transaction.
export async function setVehiclePhoto(
  db: PoolClient,
  agency: string,
  vehicle: string,
  previous: string | null,
  bytes?: Buffer,
) {
  const args = [agency, vehicle];
  const current =
    (await db.query("SELECT id FROM vehicle_photos WHERE agency_id=$1 AND vehicle_id=$2", args))
      .rows[0]?.id ?? null;
  if (previous !== current)
    throw new Problem(409, "The photo changed. Reopen the vehicle to see the latest version.");
  if (!bytes) {
    if (!current) throw new Problem(404, "Vehicle photo unavailable.");
    await db.query("DELETE FROM vehicle_photos WHERE agency_id=$1 AND vehicle_id=$2", args);
    return;
  }
  const jpeg = await vehicleJpeg(bytes);
  const thumb = await sharp(jpeg)
    .resize({ width: 300, height: 200, fit: "cover", withoutEnlargement: true })
    .jpeg({ quality: 82 })
    .toBuffer();
  await db.query(
    `INSERT INTO vehicle_photos(agency_id,vehicle_id,jpeg,thumbnail) VALUES($1,$2,$3,$4)
    ON CONFLICT (agency_id,vehicle_id) DO UPDATE SET id=excluded.id,jpeg=excluded.jpeg,thumbnail=excluded.thumbnail`,
    [...args, jpeg, thumb],
  );
}

export async function readVehiclePhoto(
  db: PoolClient,
  agency: string,
  id: string,
  thumb = false,
  vehicle?: string,
) {
  z.uuid().parse(id);
  const image = (
    await db.query(
      `SELECT CASE WHEN $3 THEN thumbnail ELSE jpeg END AS bytes FROM vehicle_photos
    WHERE agency_id=$1 AND id=$2 AND ($4::uuid IS NULL OR vehicle_id=$4)`,
      [agency, id, thumb, vehicle ?? null],
    )
  ).rows[0];
  if (!image) throw new Problem(404, "Vehicle photo unavailable.");
  return image.bytes as Buffer;
}
