import { z } from "zod";
import type { PoolClient } from "pg";
import type { Actor } from "./types";
import { balances, currencyCodes, type Movement, type Terms } from "./money";
import { Problem } from "./problem";

const amount = z.number().int().min(0).max(999999999);
export const pricing = z
  .object({
    currency: z.enum(currencyCodes),
    rental: amount,
    advance: amount,
    deposit: amount,
    conditions: z.string().trim().max(600),
  })
  .refine((data) => data.advance <= data.rental);

export const ledgerSql = `SELECT l.id,l.kind,l.amount,l.method,l.note,l.target,l.recorded_at AS "recordedAt",s.name AS staff
  FROM ledger l JOIN staff s ON s.agency_id=l.agency_id AND s.id=l.actor_id
  WHERE l.agency_id=b.agency_id AND l.booking_id=b.id ORDER BY l.revision`;

export function validateTotals(entries: Movement[], terms: Terms) {
  const totals = balances(entries);
  if (
    totals.available < 0 ||
    totals.collected > terms.deposit ||
    totals.rental < 0 ||
    totals.rental > terms.rental
  )
    throw new Problem(
      409,
      "The amount exceeds the balance available. Check receipts and pending decisions.",
    );
}

const decision = z.object({
  kind: z.enum(["approve", "decline", "reverse"]),
  target: z.uuid(),
  note: z.string().trim().min(1).max(240),
});
const receipt = z.object({
  kind: z.enum(["collect", "refund", "rental", "rentalRefund", "review"]),
  amount: amount.positive(),
  method: z.enum(["cash", "transfer", "card"]),
  note: z.string().trim().max(240),
});

export async function postMoney(
  db: PoolClient,
  actor: Actor,
  booking: { id: string; revision: number; status: string; terms: Terms | null },
  input: unknown,
) {
  if (!booking.terms || ["maintenance", "expired", "quote", "hold"].includes(booking.status)) {
    throw new Problem(409, "Set the rental terms and confirm the booking before posting money.");
  }
  const { id, revision } = booking;
  const entries = (
    await db.query<Movement>("SELECT * FROM ledger WHERE agency_id=$1 AND booking_id=$2", [
      actor.agency,
      id,
    ])
  ).rows;
  const data = z.union([receipt, decision]).parse(input);
  const event: Movement = {
    kind: data.kind,
    amount: 0,
    note: data.note,
    method: "",
    target: null,
    id: crypto.randomUUID(),
    staff: actor.name,
    recordedAt: new Date().toISOString(),
  };
  if ("target" in data) {
    if (actor.role !== "owner") throw new Problem(403, "Only an owner can review or correct payments.");
    const original = entries.find((e) => e.id === data.target);
    if (!original || entries.some((e) => e.target === data.target))
      throw new Problem(409, "This entry is unavailable or already resolved.");
    const allowed =
      data.kind === "reverse" ? ["rental", "rentalRefund", "collect", "refund", "approve"] : ["review"];
    if (!allowed.includes(original.kind))
      throw new Problem(409, "This decision does not apply to the selected entry.");
    event.amount = original.amount;
    event.target = original.id;
  } else {
    if (booking.status === "cancelled" && ["collect", "rental"].includes(data.kind))
      throw new Problem(409, "This booking is cancelled.");
    if (data.kind === "review" && !data.note)
      throw new Problem(422, "Give a reason for the proposed retention.");
    event.amount = data.amount;
    event.method = data.kind === "review" ? "" : data.method;
  }
  validateTotals([...entries, event], booking.terms);
  await db.query(
    `INSERT INTO ledger(id,agency_id,booking_id,actor_id,revision,kind,amount,method,note,target)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [
      event.id,
      actor.agency,
      id,
      actor.id,
      revision + 1,
      event.kind,
      event.amount,
      event.method,
      event.note,
      event.target,
    ],
  );
  await db.query("UPDATE bookings SET revision=revision+1 WHERE agency_id=$1 AND id=$2", [
    actor.agency,
    id,
  ]);
  return { id };
}
