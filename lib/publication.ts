import type { PoolClient } from "pg";
import { z } from "zod";
import { vehicleJpeg, readVehiclePhoto } from "./vehicle-photos";
import { Problem } from "./problem";
import type { Actor } from "./types";
import { currencyCodes } from "./money";
import { services, gearboxes, themes, catalogue, type Site, type EditorData } from "./showcase";

const address = z
  .string()
  .min(3)
  .max(60)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .refine((s) => s !== "exemple");
const profile = z.object({
  name: z.string().trim().min(1).max(80),
  city: z.string().trim().min(1).max(80),
  description: z.string().trim().max(380),
  email: z.union([z.email().max(254), z.literal("")]),
  phone: z
    .string()
    .trim()
    .regex(/^(?:\+?[0-9][0-9 .()-]{5,23}[0-9])?$/)
    .refine((t) => !t || /^\d{7,15}$/.test(t.replace(/\D/g, ""))),
  services: z.array(z.enum(services)).max(services.length),
  theme: z.enum(themes),
  currency: z.enum(currencyCodes),
  offers: z
    .array(
      z.object({
        vehicle: z.uuid(),
        gearbox: z.union([z.enum(gearboxes), z.literal("")]),
        seats: z.number().int().min(1).max(99).nullable(),
        rate: z.number().int().min(0).max(9999999999).nullable(),
        photo: z.uuid().nullable(),
      }),
    )
    .max(250),
});
type Row = {
  profile: Omit<Site, "slug" | "revision" | "published">;
  slug: string;
  revision: number;
  published: boolean;
};
const owner = (actor: Actor) => {
  if (actor.role !== "owner") throw new Problem(403, "Seul le propriétaire peut gérer la vitrine.");
};
function fromRow({ profile, ...state }: Row): Site {
  return { ...profile, ...state };
}
export async function readEditor(db: PoolClient, actor: Actor): Promise<EditorData> {
  owner(actor);
  const saved = (
    await db.query<Row>(
      "SELECT slug,profile,revision,published FROM agency_sites WHERE agency_id=$1",
      [actor.agency],
    )
  ).rows[0];
  const cars = (
    await db.query(
      `SELECT v.id,model,category,plate,picture,
       p.id AS "photoId"
       FROM vehicles v LEFT JOIN vehicle_photos p ON p.agency_id=v.agency_id AND p.vehicle_id=v.id
       WHERE v.agency_id=$1 ORDER BY v.position`,
      [actor.agency],
    )
  ).rows;
  const currency = (await db.query("SELECT currency FROM agencies WHERE id=$1", [actor.agency]))
    .rows[0].currency;
  const slug = actor.company
    .normalize("NFD")
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 48)
    .replace(/^-|-$/g, "");
  return {
    actor: actor.id,
    cars,
    site: saved
      ? fromRow(saved)
      : {
          published: false,
          revision: 0,
          name: actor.company,
          city: "",
          description: "",
          phone: "",
          email: "",
          currency,
          services: [],
          theme: "Indigo",
          offers: [],
          slug: address.safeParse(slug).success ? slug : "",
        },
  };
}
export async function saveSite(db: PoolClient, actor: Actor, input: unknown) {
  owner(actor);
  const { revision, action } = z
    .object({
      revision: z.number().int().nonnegative(),
      action: z.enum(["publish", "draft", "withdraw"]),
    })
    .parse(input);
  const agency = actor.agency;
  await db.query("SELECT id FROM agencies WHERE id=$1 FOR UPDATE", [agency]);
  const prior = (
    await db.query<Row>(
      "SELECT slug,revision,published,profile FROM agency_sites WHERE agency_id=$1",
      [agency],
    )
  ).rows[0];
  if ((prior?.revision ?? 0) !== revision)
    throw new Problem(
      409,
      "La vitrine a changé. Rechargez la page avant de modifier la publication.",
    );
  if (action === "withdraw") {
    if (!prior?.published) throw new Problem(409, "Cette page est déjà hors ligne.");
    await db.query("UPDATE agency_sites SET published=false,revision=revision+1 WHERE agency_id=$1", [
      agency,
    ]);
    return {};
  }
  if (action === "draft" && prior?.published)
    throw new Problem(409, "Retirez la page publique avant de la repasser en brouillon.");
  const { slug, site } = z.object({ slug: address, site: profile }).parse(input);
  if (prior && prior.slug !== slug) throw new Problem(409, "L’adresse est déjà définie.");
  if (action === "publish" && (!site.offers.length || (!site.email && !site.phone)))
    throw new Problem(422, "Sélectionnez un véhicule et indiquez un téléphone ou un e-mail.");
  const ids = site.offers.map((o) => o.vehicle);
  const found = await db.query("SELECT id FROM vehicles WHERE agency_id=$1 AND id=ANY($2::uuid[])", [
    agency,
    ids,
  ]);
  if (found.rowCount !== ids.length) throw new Problem(422, "Vérifiez la sélection des véhicules.");
  const images = site.offers.filter((o) => o.photo);
  const refs = images.map((o) => o.photo);
  const valid = await db.query(
    `SELECT p.id FROM catalogue_images p JOIN unnest($2::uuid[],$3::uuid[]) x(photo,vehicle)
 ON p.id=x.photo AND p.vehicle_id=x.vehicle WHERE p.agency_id=$1`,
    [agency, refs, images.map((o) => o.vehicle)],
  );
  if (valid.rowCount !== images.length)
    throw new Problem(422, "Photo indisponible. Choisissez une nouvelle image.");
  const saved = await db.query(
    `INSERT INTO agency_sites(agency_id,slug,published,profile) VALUES($1,$2,$3,$4)
  ON CONFLICT(agency_id) DO UPDATE SET revision=agency_sites.revision+1,published=excluded.published,profile=excluded.profile`,
    [agency, slug, action === "publish", site],
  );
  if (saved.rowCount)
    await db.query("DELETE FROM catalogue_images WHERE agency_id=$1 AND NOT(id=ANY($2::uuid[]))", [
      agency,
      refs,
    ]);
  return {};
}
export async function readCatalogue(db: PoolClient, slug: string) {
  if (!address.safeParse(slug).success) return null;
  const row = (
    await db.query<Row & { agency_id: string }>(
      "SELECT agency_id,slug,revision,profile,published FROM agency_sites WHERE slug=$1 AND published",
      [slug],
    )
  ).rows[0];
  if (!row) return null;
  const cars = await db.query(
    "SELECT id,model,category,picture FROM vehicles WHERE agency_id=$1 AND id=ANY($2::uuid[])",
    [row.agency_id, row.profile.offers.map((o) => o.vehicle)],
  );
  return catalogue(fromRow(row), cars.rows);
}

export async function uploadCatalogueImage(
  db: PoolClient,
  actor: Actor,
  vehicle: string,
  source: Buffer | { photoId: string },
) {
  owner(actor);
  z.uuid().parse(vehicle);
  const args = [actor.agency, vehicle];
  await db.query("SELECT id FROM agencies WHERE id=$1 FOR UPDATE", [actor.agency]);
  if (!(await db.query("SELECT id FROM vehicles WHERE agency_id=$1 AND id=$2", args)).rowCount)
    throw new Problem(404, "Véhicule introuvable.");
  const jpeg = Buffer.isBuffer(source)
    ? await vehicleJpeg(source)
    : await readVehiclePhoto(db, actor.agency, source.photoId, false, vehicle);
  // One spare image per car during editing. Never replace a saved photo before publication.
  await db.query(
    `DELETE FROM catalogue_images p WHERE agency_id=$1 AND vehicle_id=$2 AND NOT EXISTS(
 SELECT 1 FROM agency_sites s WHERE s.agency_id=p.agency_id AND (s.profile->'offers') @> jsonb_build_array(jsonb_build_object('photo',p.id)))`,
    args,
  );
  return (
    await db.query(
      "INSERT INTO catalogue_images(agency_id,vehicle_id,jpeg) VALUES ($1,$2,$3) RETURNING id",
      [...args, jpeg],
    )
  ).rows[0];
}
export async function readCatalogueImage(db: PoolClient, id: string, access: Actor | string) {
  if (typeof access !== "string") owner(access);
  if (!z.uuid().safeParse(id).success) return null;
  const result =
    typeof access === "string"
      ? await db.query(
          `SELECT p.jpeg FROM catalogue_images p JOIN agency_sites s ON s.agency_id=p.agency_id
 WHERE p.id=$1 AND s.slug=$2 AND s.published AND (s.profile->'offers') @> jsonb_build_array(jsonb_build_object('photo',p.id))`,
          [id, access],
        )
      : await db.query("SELECT jpeg FROM catalogue_images WHERE id=$1 AND agency_id=$2", [
          id,
          access.agency,
        ]);
  return (result.rows[0]?.jpeg ?? null) as Buffer | null;
}
