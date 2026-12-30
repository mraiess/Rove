import type { PoolClient } from "pg";
import { agencyTime, type Actor, type RegisterDay } from "./types";

// Date cutoffs use the same pinned time-zone data as the front desk, including
// short/long days. A reversal removes its original entry from that entry's day.
export async function dailyRegister(db: PoolClient, actor: Actor, now: number) {
  if (actor.role !== "owner") return [];
  const today = agencyTime(actor.zone, now).startOf("day");
  const days = Array.from({ length: 31 }, (_, i) => today.plus({ days: i - 29 }).startOf("day"));
  const { rows } = await db.query<RegisterDay & { n: number }>(
    `
    WITH periods AS (
      SELECT t AS begins,lead(t) OVER (ORDER BY n) AS ends,n::integer AS n
      FROM unnest($2::timestamptz[]) WITH ORDINALITY d(t,n)
    )
    SELECT p.n, b.terms->>'currency' AS currency,
      sum(CASE WHEN l.kind='rental' THEN l.amount ELSE 0 END)::float8 AS paid,
      sum(CASE WHEN l.kind='rentalRefund' THEN l.amount ELSE 0 END)::float8 AS refunded,
      sum(CASE WHEN l.kind='collect' THEN l.amount ELSE 0 END)::float8 AS collected,
      sum(CASE WHEN l.kind='refund' THEN l.amount ELSE 0 END)::float8 AS released,
      sum(CASE WHEN l.kind='approve' THEN l.amount ELSE 0 END)::float8 AS retained
    FROM ledger l JOIN bookings b ON b.id=l.booking_id AND b.agency_id=l.agency_id
    JOIN periods p ON l.recorded_at>=p.begins AND l.recorded_at<p.ends
    WHERE l.agency_id=$1 AND l.recorded_at >= $3 AND l.recorded_at < $4
      AND l.kind IN ('rental','rentalRefund','collect','refund','approve') AND l.method<>'opening'
      AND NOT EXISTS (SELECT 1 FROM ledger r WHERE r.agency_id=$1 AND r.booking_id=l.booking_id AND r.target=l.id AND r.kind='reverse')
    GROUP BY p.n,b.terms->>'currency' ORDER BY p.n,currency`,
    [actor.agency, days.map((d) => d.toUTC().toISO()), days[0].toJSDate(), days[30].toJSDate()],
  );
  return rows.map(({ n, ...row }) => ({ ...row, date: days[n - 1].toISODate()! }));
}
