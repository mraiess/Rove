import type { PoolClient } from "pg";
import { identify } from "./auth";
import { transaction } from "./db";
import { workspace } from "./desk";
import { digest } from "./problem";
import { agencyTime, type Actor, type Workspace } from "./types";

// Inserts and edits change the stamp at commit. Expiring links and invites also
// change the next boundary, even when no staff or customer has made a write.
export async function workspaceVersion(db: PoolClient, actor: Actor): Promise<string | null> {
  const row = (
    await db.query(
      `SELECT stamp,
    EXISTS(SELECT 1 FROM bookings WHERE agency_id=$1 AND status IN ('hold','quote') AND expires_at<=now()) AS expired,
    (SELECT min(expires_at)::text FROM trip_grants WHERE agency_id=$1 AND expires_at>now()) AS grant_expiry,
    (SELECT min(expires_at)::text FROM invites WHERE agency_id=$1 AND expires_at>now()) AS invite_expiry
    FROM workspace_versions WHERE agency_id=$1`,
      [actor.agency],
    )
  ).rows[0];
  // Let the full read expire the offers and commit the resulting status changes.
  if (!row || row.expired) return null;
  return digest(
    JSON.stringify([
      actor.id,
      actor.agency,
      actor.role,
      agencyTime(actor.zone, Date.now()).toISODate(),
      row.stamp,
      row.grant_expiry,
      row.invite_expiry,
    ]),
  );
}

export async function refreshWorkspace(
  sessionId: string | undefined,
  previous: string | null,
  focus?: string,
): Promise<{
  version: string | null;
  data: Workspace | null;
  asOf: number;
}> {
  // A repeatable snapshot keeps the vehicle list, reservations and stamp together.
  // Retry a concurrent expiry or revocation with a fresh membership check.
  for (let attempt = 0; ; attempt++) {
    try {
      return await transaction(async (db) => {
        await db.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");
        const actor = await identify(db, sessionId);
        const stamp = await workspaceVersion(db, actor);
        const version = focus && stamp ? digest(stamp + focus) : stamp;
        const data = version && previous === version ? null : await workspace(db, actor, { focus });
        return { version, data, asOf: Date.now() };
      });
    } catch (error) {
      if (attempt >= 2 || (error as { code?: string }).code !== "40001") throw error;
    }
  }
}
