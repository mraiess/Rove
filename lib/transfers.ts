import type { PoolClient } from "pg";
import { parse } from "csv-parse/sync";
import { z } from "zod";
import type { Actor, Review } from "./types";
import { settingsFor } from "./availability";
import { pricing } from "./accounts";
import { digest, Problem } from "./problem";
import { minor } from "./money";

export const headings = "plate,model,category,customer,phone,pickup,return,currency,rental,deposit,held";
const timestamp = z.iso.datetime({ offset: true });

async function preview(
  db: PoolClient,
  agency: string,
  csv: string,
  turnaround: number,
): Promise<Review> {
  const review: Review = { rows: [], errors: [] };
  let lines: string[][];
  try {
    lines = parse(csv, { trim: true, skip_empty_lines: true, bom: true, max_record_size: 4096 });
  } catch {
    throw new Problem(422, "Check the CSV quoting and number of columns.");
  }
  if (lines.shift()?.join(",") !== headings || lines.length < 1 || lines.length > 250)
    throw new Problem(422, "Use the template header and 1 to 250 data rows.");
  const fleet = (
    await db.query("SELECT id,plate,model,category,needs_clearance FROM vehicles WHERE agency_id=$1", [
      agency,
    ])
  ).rows;
  const blocked = (
    await db.query(
      `SELECT v.plate,b.starts_at,b.blocked_until AS ends_at FROM bookings b
      JOIN vehicles v ON b.vehicle_id=v.id AND b.agency_id=v.agency_id WHERE b.agency_id=$1
      AND b.status IN ('confirmed','hold','out','maintenance') AND b.blocked_until>now()`,
      [agency],
    )
  ).rows;
  for (const [index, line] of lines.entries()) {
    const [raw, model, category, title, phone, start, end, currency, price, deposit, held] = line;
    const plate = raw.toUpperCase().replace(/\s+/g, " ");
    const error = (message: string) => review.errors.push("Row " + (index + 2) + " · " + message);
    if (
      !plate ||
      !model ||
      !category ||
      plate.length > 24 ||
      model.length > 80 ||
      category.length > 30
    ) {
      error("Check vehicle model, plate and category.");
      continue;
    }
    const existing = fleet.find((v) => v.plate === plate) ?? review.rows.find((v) => v.plate === plate);
    if (existing && (existing.model !== model || existing.category !== category)) {
      error("Plate " + plate + " is assigned to a different vehicle.");
      continue;
    }
    const rental = minor(price);
    const expected = minor(deposit);
    const opening = minor(held);
    if (line.slice(3).some(Boolean)) {
      if (!title || title.length > 80 || phone.length > 35) {
        error("Check customer and phone.");
        continue;
      }
      if (
        !timestamp.safeParse(start).success ||
        !timestamp.safeParse(end).success ||
        Date.parse(start) <= Date.now() ||
        Date.parse(end) <= Date.parse(start)
      ) {
        error("Supply future times with seconds, a UTC offset and a later return.");
        continue;
      }
      if (
        !pricing.safeParse({ currency, rental, advance: 0, deposit: expected, conditions: "" })
          .success ||
        opening < 0 ||
        opening > expected
      ) {
        error("Check currency, rental, deposit and opening balance.");
        continue;
      }
      if (existing?.needs_clearance) error("Vehicle awaiting clearance.");
      if (
        blocked.some(
          (b) =>
            b.plate === plate &&
            b.starts_at.getTime() < Date.parse(end) + turnaround * 60000 &&
            b.ends_at.getTime() > Date.parse(start),
        )
      ) {
        error("Overlapping assignment for " + plate + ".");
      }
      blocked.push({
        plate,
        starts_at: new Date(start),
        ends_at: new Date(Date.parse(end) + turnaround * 60000),
      });
    } else if (existing) {
      error("Duplicate vehicle-only row for " + plate + ".");
    }
    review.rows.push({
      plate,
      model,
      category,
      title,
      phone,
      start,
      end,
      currency,
      rental: title ? rental : 0,
      deposit: title ? expected : 0,
      held: title ? opening : 0,
    });
  }
  return review;
}

export async function transfer(db: PoolClient, actor: Actor, input: unknown, commit: boolean) {
  if (actor.role !== "owner") throw new Problem(403, "Only owners can import records.");
  const { csv, settingsVersion } = z
    .object({ settingsVersion: z.number().int().positive().optional(), csv: z.string().max(200000) })
    .parse(input);
  const fingerprint = digest(csv);
  if (commit) {
    const batch = await db.query(
      `INSERT INTO import_batches(agency_id,actor_id,fingerprint)
      VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING id`,
      [actor.agency, actor.id, fingerprint],
    );
    if (!batch.rowCount) {
      const existing = await db.query(
        "SELECT id FROM import_batches WHERE agency_id=$1 AND fingerprint=$2",
        [actor.agency, fingerprint],
      );
      return { id: existing.rows[0].id as string };
    }
  }
  const settings = await settingsFor(db, actor.agency, commit);
  if (settingsVersion && settingsVersion !== settings.version)
    throw new Problem(409, "Agency settings changed. Preview again.");
  const review = await preview(db, actor.agency, csv, settings.turnaround);
  if (!commit) return { review };
  if (review.errors.length) throw new Problem(422, review.errors[0] + " Preview the file again.");
  const rows = [...review.rows].sort((a, b) => a.plate.localeCompare(b.plate));
  for (const row of rows) {
    const vehicle = await db.query(
      `INSERT INTO vehicles(agency_id,plate,model,category) VALUES($1,$2,$3,$4)
      ON CONFLICT(agency_id,plate) DO UPDATE SET plate=excluded.plate
        WHERE vehicles.model=excluded.model AND vehicles.category=excluded.category AND NOT vehicles.needs_clearance RETURNING id`,
      [actor.agency, row.plate, row.model, row.category],
    );
    if (!vehicle.rowCount) throw new Problem(409, "Fleet details changed. Review the file again.");
    if (!row.title) continue;
    const terms = {
      currency: row.currency,
      rental: row.rental,
      advance: 0,
      deposit: row.deposit,
      conditions: "",
    };
    const rental = await db.query(
      `INSERT INTO bookings(agency_id,vehicle_id,title,phone,starts_at,ends_at,status,terms,instructions)
      VALUES($1,$2,$3,$4,$5,$6,'confirmed',$7,$8) RETURNING id`,
      [
        actor.agency,
        vehicle.rows[0].id,
        row.title,
        row.phone,
        row.start,
        row.end,
        terms,
        settings.instructions,
      ],
    );
    if (row.held)
      await db.query(
        `INSERT INTO ledger(agency_id,booking_id,actor_id,revision,kind,amount,method,note)
      VALUES ($1,$2,$3,1,'collect',$4,'opening','Imported opening balance')`,
        [actor.agency, rental.rows[0].id, actor.id, row.held],
      );
  }
  const result = await db.query("SELECT id FROM import_batches WHERE agency_id=$1 AND fingerprint=$2", [
    actor.agency,
    fingerprint,
  ]);
  return { id: result.rows[0].id as string };
}
