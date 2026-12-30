import { useText } from "@/components/appearance";
import { useEffect, useState } from "react";
import { delMany, keys } from "idb-keyval";
import { angles, type Phase } from "@/lib/types";
import { Camera, Trash2 } from "lucide-react";
import type { Panel } from "./common";
import type { ViewProps } from "./operations";

type LocalDraft = {
  id: string;
  vehicleId: string;
  bookingId: string;
  phase: Phase;
  keys: string[];
  photos: number;
};

async function listDrafts(staff: string) {
  const groups = new Map<string, LocalDraft>();
  for (const key of await keys()) {
    if (typeof key !== "string") continue;
    const [owner, bookingId, vehicleId, phase, slot, ...other] = key.split("/");
    if (
      owner !== staff ||
      !bookingId ||
      !vehicleId ||
      (phase !== "pickup" && phase !== "return") ||
      other.length
    )
      continue;
    if (slot !== "draft" && !angles.some((angle) => slot === angle)) continue;
    const id = [staff, bookingId, vehicleId, phase].join("/");
    const draft: LocalDraft = groups.get(id) ?? { id, bookingId, vehicleId, phase, keys: [], photos: 0 };
    draft.keys.push(key);
    if (slot !== "draft") draft.photos++;
    groups.set(id, draft);
  }
  return Array.from(groups.values());
}

export function useInspectionDrafts(staff: string, panel?: Panel["kind"]) {
  const [drafts, setDrafts] = useState<LocalDraft[]>();
  const [unavailable, setUnavailable] = useState(false);
  const [version, reload] = useState(0);
  useEffect(() => {
    if (panel === "inspect") return;
    let active = true;
    const refresh = () =>
      listDrafts(staff)
        .then((list) => {
          if (active) {
            setDrafts(list);
            setUnavailable(false);
          }
        })
        .catch(() => {
          if (active) setUnavailable(true);
        });
    void refresh();
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.removeEventListener("focus", refresh);
    };
  }, [staff, panel, version]);
  return { drafts, unavailable, refresh: () => reload((n) => n + 1) };
}

export function InspectionDrafts({
  data,
  open,
  local,
}: ViewProps & { local: ReturnType<typeof useInspectionDrafts> }) {
  const tr = useText();

  const [removing, setRemoving] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function discard(draft: LocalDraft) {
    setBusy(true);
    setError("");
    try {
      await delMany(draft.keys);
      setRemoving("");
      local.refresh();
    } catch {
      setError(tr("Could not clear the local copy. Check your browser storage settings."));
    } finally {
      setBusy(false);
    }
  }
  if (local.unavailable) return <p role="alert">{tr("This browser cannot access saved drafts.")}</p>;
  if (!local.drafts) return <p>{tr("Checking this device…")}</p>;
  return (
    <div className="stack">
      <p>
        {tr(
          "These unfinished readings and photos are stored in your browser profile. Only drafts for your account appear here.",
        )}
      </p>
      {!local.drafts.length && <div className="empty">{tr("No local inspection drafts")}</div>}
      {local.drafts.map((d) => {
        const booking = data.bookings.find((b) => b.id === d.bookingId);
        const car = data.vehicles.find((v) => v.id === d.vehicleId);
        const canResume =
          booking &&
          booking.vehicleId === d.vehicleId &&
          (d.phase === "return"
            ? booking.status === "out"
            : booking.status === "confirmed" &&
              !car?.needsClearance &&
              Date.parse(booking.start) <= data.asOf &&
              data.asOf < Date.parse(booking.end));
        return (
          <div className="entry" key={d.id}>
            <strong>
              {d.phase === "pickup" ? tr("Pickup") : tr("Return")} · {car?.model} {car?.plate}
            </strong>
            <small>
              {booking ? tr("Booking #") + booking.reference : tr("Booking unavailable")} ·{" "}
              {d.photos
                ? d.photos + tr(" pending photo") + (d.photos === 1 ? "" : "s")
                : tr("Saved readings")}
            </small>
            {!canResume && (
              <small>
                {tr(
                  "The original handover is no longer available. Review the booking before clearing this draft.",
                )}
              </small>
            )}
            {removing === d.id ? (
              <>
                <p>
                  {tr(
                    "Delete these unsent files and readings from this device? Submitted records and photos already saved by the agency stay intact.",
                  )}
                </p>
                <div className="pair">
                  <button className="danger" disabled={busy} onClick={() => discard(d)}>
                    {tr("Delete local draft")}
                  </button>
                  <button className="outline" disabled={busy} onClick={() => setRemoving("")}>
                    {tr("Keep draft")}
                  </button>
                </div>
              </>
            ) : (
              <div className="pair">
                {booking && (
                  <button
                    className="outline"
                    onClick={() =>
                      open(canResume ? { kind: "inspect", booking } : { kind: "details", booking })
                    }
                  >
                    <Camera />
                    {canResume ? tr("Resume inspection") : tr("Review booking")}
                  </button>
                )}
                <button className="link red" disabled={busy} onClick={() => setRemoving(d.id)}>
                  <Trash2 />
                  {tr("Discard")}
                </button>
              </div>
            )}
          </div>
        );
      })}
      {error && (
        <p role="alert" className="error">
          {tr(error)}
        </p>
      )}
    </div>
  );
}
