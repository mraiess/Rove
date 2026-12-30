import type { PoolClient } from "pg";
import { DateTime } from "luxon";
import { agencyTime, type Status } from "./types";

const cars = [
  ["Volkswagen Golf", "12458 A 6", "Compact"],
  ["Dacia Duster", "38742 B 7", "SUV"],
  ["Renault Clio", "65190 A 6", "Compact"],
  ["Toyota Corolla", "21937 D 8", "Sedan"],
  ["Peugeot 208", "90451 B 6", "Compact"],
  ["BMW X5", "48710 C 7", "SUV"],
  ["Hyundai Tucson", "72158 A 6", "SUV"],
  ["Volkswagen Passat", "81034 C 7", "Sedan"],
  ["Mercedes Vito", "51387 D 6", "Van"],
];

const rentals: [number, string, Status, number, number, number, number][] = [
  [0, "Youssef Amrani", "out", -2, 9, 0, 21],
  [0, "Lina Bennani", "confirmed", 2, 9, 4, 17],
  [1, "Sarah Martin", "confirmed", 0, 19, 3, 11],
  [2, "Adam El Fassi", "out", -1, 10, 1, 11],
  [2, "Nora Idrissi", "hold", 3, 8, 5, 10],
  [3, "Oil change", "maintenance", -2, 7, -1, 18],
  [3, "Omar Tazi", "confirmed", 1, 9, 3, 18],
  [4, "Sofia Rossi", "out", -2, 16, 1, 18],
  [5, "James Wilson", "hold", 1, 14, 4, 10],
  [6, "Salma Alaoui", "out", -1, 8, 0, 22],
  [6, "Routine service", "maintenance", 2, 9, 4, 11],
  [7, "Hugo Bernard", "confirmed", 1, 10, 2, 19],
  [8, "Daniel Torres", "confirmed", 2, 11, 4, 18],
  [1, "Nadia Saidi", "confirmed", 6, 9, 9, 12],
  [4, "Lucy Adams", "confirmed", 7, 8, 10, 10],
];

export async function demo(db: PoolClient, language: "en" | "fr" = "en") {
  const french = language === "fr";
  const zone = "Africa/Casablanca";
  const today = agencyTime(zone, Date.now()).startOf("day");
  const agency = (
    await db.query(
      "INSERT INTO agencies(name,zone,demo) VALUES ('Atlas Rentals',$1,true) RETURNING id",
      [zone],
    )
  ).rows[0].id;
  const owner = (
    await db.query(
      "INSERT INTO staff(agency_id,name,role) VALUES ($1,'Amine Karim','owner') RETURNING id",
      [agency],
    )
  ).rows[0].id;
  for (const [index, car] of cars.entries()) {
    const id = (
      await db.query(
        "INSERT INTO vehicles(agency_id,model,plate,category,picture) VALUES ($1,$2,$3,$4,$5) RETURNING id",
        [agency, ...car, index],
      )
    ).rows[0].id;
    for (const [carIndex, name, status, sd, sh, ed, eh] of rentals) {
      if (carIndex !== index) continue;
      const start = today.plus({ days: sd }).set({ hour: sh });
      const end = today.plus({ days: ed }).set({ hour: eh });
      const expires = status === "hold" ? DateTime.now().plus({ hours: 12 }).toISO() : null;
      const sample = await db.query(
        `INSERT INTO bookings (agency_id,vehicle_id,title,phone,status,starts_at,ends_at,expires_at,terms)
        VALUES ($1,$2,$3,'',$4,$5,$6,$7,$8) RETURNING id`,
        [
          agency,
          id,
          french && status === "maintenance"
            ? name === "Oil change"
              ? "Vidange"
              : "Entretien courant"
            : name,
          status,
          start.toISO(),
          end.toISO(),
          expires,
          status === "maintenance"
            ? null
            : {
                currency: "MAD",
                rental: (ed - sd) * 35000,
                advance: 15000,
                deposit: 150000,
                conditions: french
                  ? "Départ à l’agence principale. Rendez le véhicule avec le même niveau de carburant."
                  : "Collect at the main office. Return with the same fuel level.",
              },
        ],
      );
      if (status === "out") {
        await db.query(
          `INSERT INTO ledger(agency_id,booking_id,actor_id,revision,kind,amount,method,note)
          VALUES ($1,$2,$3,1,'collect',150000,'cash',$4)`,
          [agency, sample.rows[0].id, owner, french ? "Reçu de démonstration" : "Demo receipt"],
        );
      }
    }
  }
  return owner as string;
}
