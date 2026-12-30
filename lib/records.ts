import type { PoolClient } from "pg";
import { z } from "zod";
import { ledgerSql } from "./accounts";
import { evidenceSql } from "./evidence";
import { currencyCodes } from "./money";
import { staffOptions } from "./offers";
import { requestsSql } from "./trips";
import type { Actor, Booking, HistoryPage } from "./types";

const grant = `LEFT JOIN LATERAL (
  SELECT expires_at, CASE WHEN failures>=10 THEN failed_since+interval '10 minutes' END AS paused_until
  FROM trip_grants WHERE booking_id=b.id AND agency_id=b.agency_id AND expires_at>now()
) tg ON true`;

const fields = `id,reference,assigned_to AS "assignedTo",handover_version AS "handoverVersion",service,turnaround,instructions,blocked_until AS "blockedUntil",vehicle_id AS "vehicleId",title,phone,starts_at AS start,
    ends_at AS "end",b.expires_at AS expires,returned_at AS returned,status,revision,terms,${staffOptions("b")} AS alternatives,${evidenceSql},
    tg.expires_at AS "linkExpiry",tg.paused_until AS "linkPausedUntil",
    COALESCE((SELECT json_agg(q) FROM (${requestsSql}) q),'[]') AS requests,
    COALESCE((SELECT json_agg(e) FROM (${ledgerSql}) e),'[]') AS ledger,
    COALESCE((SELECT json_agg(json_build_object('revision',a.revision,'start',a.starts_at,'end',a.ends_at,'status',a.status,
    'alternatives',${staffOptions("a")},'instructions',a.instructions,'vehicleId',a.vehicle_id,'terms',a.terms,'recordedAt',a.recorded_at) ORDER BY a.revision)
      FROM agreements a WHERE a.booking_id=b.id AND a.agency_id=b.agency_id),'[]') AS history`;

export const pageSize = 20;
const closed = "b.status IN ('returned','cancelled','expired')";

// Pending retention is part of the amount still held. Match balances() by
// ignoring reversed receipts, approvals and refunds. Look up only this
// agency's outstanding work before expanding agreements, photos and postings.
const attention = `WITH attention AS MATERIALIZED (
  SELECT booking_id FROM trip_requests
    WHERE agency_id=$1 AND answer IS NULL AND decision IS NULL
  UNION ALL
  SELECT l.booking_id FROM ledger l
    WHERE l.agency_id=$1 AND l.kind IN ('collect','refund','approve')
    AND NOT EXISTS (
      SELECT 1 FROM ledger r WHERE r.agency_id=$1 AND r.booking_id=l.booking_id
      AND r.target=l.id AND r.kind='reverse'
    )
    GROUP BY l.booking_id
    HAVING sum(CASE WHEN l.kind='collect' THEN l.amount ELSE -l.amount END) <> 0
)`;
const earlier = `(${closed} AND b.reference < $2::bigint
  AND b.id NOT IN (SELECT booking_id FROM attention))`;

export async function staffRecords(
  db: PoolClient,
  actor: Actor,
  scope: "export" | { focus?: string },
): Promise<{ bookings: Booking[]; historyBefore: string | null; focused?: Booking }> {
  const agency = actor.agency;
  const recent =
    scope === "export"
      ? []
      : (
          await db.query<{ reference: string }>(
            `SELECT b.reference FROM bookings b WHERE b.agency_id=$1 AND ${closed}
        ORDER BY b.reference DESC LIMIT $2`,
            [agency, pageSize + 1],
          )
        ).rows;
  if (recent.length <= pageSize) {
    const { rows } = await db.query<Booking>(
      `SELECT ${fields} FROM bookings b ${grant} WHERE agency_id=$1 ORDER BY starts_at,reference`,
      [agency],
    );
    return { bookings: rows, historyBefore: null };
  }

  const historyBefore = recent[pageSize - 1].reference;
  const focus = scope === "export" ? null : scope.focus;
  // Split the cheap ID scan from the correlated evidence/ledger queries so
  // the planner knows the actual number of rows before costing those queries.
  const visible = await db.query<{ id: string }>(
    `${attention} SELECT b.id FROM bookings b WHERE b.agency_id=$1 AND NOT ${earlier}`,
    [agency, historyBefore],
  );
  const ids = visible.rows.map((row) => row.id);
  const pin = focus && !ids.includes(focus) ? focus : null;
  if (pin) ids.push(pin);
  const { rows } = await db.query<Booking>(
    `SELECT ${fields} FROM bookings b ${grant} WHERE agency_id=$1 AND id=ANY($2::uuid[])
      ORDER BY starts_at,reference`,
    [agency, ids],
  );
  const bookings = pin ? rows.filter((b) => b.id !== pin) : rows;
  const focused = pin ? rows.find((b) => b.id === pin) : undefined;
  return { bookings, historyBefore, focused };
}

const historyInput = z.object({
  before: z
    .string()
    .regex(/^[1-9]\d{0,18}$/)
    .refine((n) => n.length < 19 || n <= "9223372036854775807"),
  query: z.string().trim().max(100).default(""),
  status: z.enum(["", "returned", "cancelled", "expired"]).default(""),
  priced: z.boolean().default(false),
  currency: z.union([z.literal(""), z.enum(currencyCodes)]).default(""),
});

export async function historyPage(db: PoolClient, actor: Actor, input: unknown): Promise<HistoryPage> {
  const { before, query, status, priced, currency } = historyInput.parse(input);
  const { rows } = await db.query<Booking>(
    `${attention}, matches AS MATERIALIZED (
      SELECT b.id FROM bookings b
      JOIN vehicles v ON v.agency_id=b.agency_id AND v.id=b.vehicle_id
      WHERE b.agency_id=$1 AND ${earlier}
        AND ($3='' OR b.status::text=$3)
        AND (NOT $4::boolean OR (b.terms IS NOT NULL AND NOT b.service AND b.status IN ('returned','cancelled')))
        AND ($5='' OR b.terms->>'currency'=$5)
        AND ($6='' OR EXISTS (
          SELECT 1 FROM unnest(ARRAY[b.title,b.phone,b.reference::text,v.model,v.plate]) val
          WHERE strpos(lower(val),lower($6))>0
        ))
      ORDER BY b.reference DESC LIMIT $7
    )
    SELECT ${fields} FROM bookings b ${grant}
      WHERE b.agency_id=$1 AND b.id IN (SELECT id FROM matches) ORDER BY b.reference DESC`,
    [actor.agency, before, status, priced, currency, query, pageSize + 1],
  );
  return {
    bookings: rows.slice(0, pageSize),
    before: rows.length > pageSize ? rows[pageSize - 1].reference : null,
  };
}
