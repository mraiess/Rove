import { useText } from "@/components/appearance";
import { useState, useEffect, useRef, useCallback, type FormEvent } from "react";
import { get, set, del } from "idb-keyval";
import { Camera, Check, ZoomIn, ImagePlus } from "lucide-react";
import Image from "next/image";
import {
  freeFor,
  angles,
  type Assignment,
  type Booking,
  type Angle,
  type Photo,
  type Phase,
  type Inspection,
  localTime,
} from "@/lib/types";
import { Modal, CarName } from "./common";
import type { ViewProps, ActionProps } from "./operations";

type Access = { token: string; code: string };

function Preview({ id, caption, access }: { id: string; caption: string; access?: Access }) {
  const tr = useText();

  const [url, setUrl] = useState("");
  const [expanded, setExpanded] = useState(false);
  const token = access?.token;
  const code = access?.code;
  useEffect(() => {
    let current = true;
    let src = "";
    async function load() {
      const response = token
        ? await fetch("/api/v1/trip-photo", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token, code, id }),
          })
        : await fetch("/api/v1/photo?id=" + id);
      if (!response.ok) throw new Error();
      const blob = await response.blob();
      if (current) {
        src = URL.createObjectURL(blob);
        setUrl(src);
      }
    }
    load().catch(() => {
      if (current) setUrl("error");
    });
    return () => {
      current = false;
      if (src) URL.revokeObjectURL(src);
    };
  }, [id, token, code]);
  if (!url || url === "error")
    return <small>{url ? tr("Preview unavailable") : tr("Loading…")}</small>;
  return (
    <>
      <button
        className="preview"
        type="button"
        aria-label={tr("Enlarge ") + caption}
        onClick={() => setExpanded(true)}
      >
        <Image unoptimized src={url} width={200} height={125} alt={caption} />
        <ZoomIn />
      </button>
      {expanded && (
        <Modal title={caption} close={() => setExpanded(false)}>
          <Image unoptimized className="enlarged" width={900} height={600} src={url} alt={caption} />
        </Modal>
      )}
    </>
  );
}

export function Comparison({
  photos,
  inspections,
  zone,
  access,
  previous = [],
  acknowledge,
  disabled,
}: {
  acknowledge?: (id: string) => void;
  disabled?: boolean;
  photos: Photo[];
  inspections: Inspection[];
  zone: string;
  access?: Access;
  previous?: Assignment[];
}) {
  const tr = useText();

  return (
    <div className="stack">
      {previous.map((car) => (
        <details key={car.vehicleId}>
          <summary>
            {car.model} · {car.plate} {tr("· Previous vehicle")}
          </summary>
          <p>
            {localTime(car.start, zone).setLocale(tr.locale).toFormat("dd LLL HH:mm")} –{" "}
            {localTime(car.end, zone).setLocale(tr.locale).toFormat("dd LLL HH:mm")}
          </p>
          <Comparison
            photos={car.photos}
            inspections={car.inspections}
            zone={zone}
            access={access}
            acknowledge={acknowledge}
            disabled={disabled}
          />
        </details>
      ))}
      <div className="comparison">
        {(["pickup", "return"] as const).map((phase) => {
          const item = inspections.find((i) => i.phase === phase);
          return (
            <div key={phase}>
              <h3>{phase === "pickup" ? tr("Pickup") : tr("Return")}</h3>
              {item ? (
                <>
                  <small>
                    {localTime(item.recordedAt, zone).setLocale(tr.locale).toFormat("d LLL HH:mm")}
                  </small>
                  <b>{item.odometer.toLocaleString()} km</b> · {item.fuel}
                  {tr("% fuel")}
                  {item.notes && <p>{item.notes}</p>}
                  {item.reviewedAt && (
                    <small>
                      {tr("Reviewed by customer ·")}{" "}
                      {localTime(item.reviewedAt, zone).setLocale(tr.locale).toFormat("d LLL HH:mm")}{" "}
                      {tr("· Agreement")} {item.agreementRevision}
                    </small>
                  )}
                  {item.exception && (
                    <small>
                      {tr("Missing photos ·")} {item.exception}
                    </small>
                  )}
                </>
              ) : (
                <small>{tr("No inspection recorded")}</small>
              )}
            </div>
          );
        })}
      </div>
      {angles.map((angle) => {
        const pair = photos.filter((p) => p.angle === angle);
        if (!pair.length) return null;
        return (
          <div key={angle}>
            <h3 className="angle">{tr(angle)}</h3>
            <div className="comparison">
              {(["pickup", "return"] as const).map((phase) => {
                const photo = pair.find((p) => p.phase === phase);
                return (
                  <div key={phase}>
                    {photo ? (
                      <Preview
                        key={photo.id}
                        id={photo.id}
                        caption={tr(phase) + " · " + tr(angle)}
                        access={access}
                      />
                    ) : (
                      <small>
                        {tr.locale === "fr"
                          ? "Aucune photo de " + tr(phase)
                          : tr("No ") + phase + tr(" photo")}
                      </small>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
      {acknowledge && inspections.some((i) => !i.reviewedAt) && (
        <>
          <small>
            {tr(
              "Mark a report as reviewed to tell the agency you saw it. This does not approve any charges. Use Requests to flag a concern.",
            )}
          </small>
          {inspections
            .filter((i) => !i.reviewedAt)
            .map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={disabled}
                className="outline"
                onClick={() => acknowledge(item.id)}
              >
                <Check />
                {tr.locale === "fr"
                  ? "J’ai consulté le rapport de " + tr(item.phase)
                  : tr("I reviewed the ") + item.phase + tr(" report")}
              </button>
            ))}
        </>
      )}
    </div>
  );
}

type Pending = { file: File; key: string; previous: string | null; revision: number };
function LocalPreview({ file, angle }: { file: File; angle: Angle }) {
  const tr = useText();

  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return;
    const objectURL = URL.createObjectURL(file);
    let active = true;
    queueMicrotask(() => {
      if (active) setUrl(objectURL);
    });
    return () => {
      active = false;
      URL.revokeObjectURL(objectURL);
    };
  }, [file]);
  return url ? (
    <Image
      unoptimized
      className="pending-preview"
      width={200}
      height={125}
      alt={tr("Pending ") + tr(angle) + tr(" photo")}
      src={url}
    />
  ) : null;
}

function Slot({
  angle,
  booking,
  phase,
  staff,
  save,
  photo,
  queueKey,
  waiting,
}: {
  angle: Angle;
  booking: Booking;
  phase: Phase;
  staff: string;
  save: (photo: Photo) => void;
  photo?: Photo;
  queueKey: string;
  waiting: (angle: Angle, pending: boolean) => void;
}) {
  const tr = useText();

  const [pending, setPending] = useState<Pending>();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const restored = useRef(false);
  const [localOnly, setLocalOnly] = useState(false);
  const [ready, setReady] = useState(false);
  const differentSlot = pending && pending.previous !== (photo?.id ?? null);
  const needsReview = pending && pending.revision !== booking.revision;
  async function upload(item: Pending) {
    setUploading(true);
    setError("");
    try {
      const metadata = {
        bookingId: booking.id,
        vehicleId: booking.vehicleId,
        angle,
        phase,
        revision: item.revision,
        key: item.key,
        previous: item.previous,
      };
      const response = await fetch("/api/v1/photo", {
        method: "POST",
        headers: {
          "Content-Type": "application/octet-stream",
          "X-Staff-Id": staff,
          "X-Upload": JSON.stringify(metadata),
        },
        body: item.file,
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.message);
        return;
      }
      save({ id: result.id, phase, angle, takenAt: new Date().toISOString() });
      waiting(angle, false);
      setPending(undefined);
      await del(queueKey).catch(() => {});
    } catch {
      setError(tr("Upload interrupted. Retry when online."));
    } finally {
      setUploading(false);
    }
  }
  useEffect(() => {
    let active = true;
    get<Pending>(queueKey)
      .then((item) => {
        if (!active || restored.current) return;
        restored.current = true;
        if (item && item.key !== photo?.id) {
          setPending(item);
          waiting(angle, true);
        } else {
          if (item) void del(queueKey).catch(() => {});
          waiting(angle, false);
        }
      })
      .catch(() => {
        if (active && !restored.current) waiting(angle, false);
      })
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, [queueKey, waiting, angle, photo?.id]);
  function choose(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) void select(file);
  }
  async function select(file: File) {
    restored.current = true;
    if (file.size > 8388608) {
      setError(tr("Use a file up to 8 MB."));
      return;
    }
    const item = {
      file,
      previous: photo?.id ?? null,
      key: crypto.randomUUID(),
      revision: booking.revision,
    };
    setUploading(true);
    setPending(item);
    waiting(angle, true);
    setLocalOnly(false);
    await set(queueKey, item).catch(() => setLocalOnly(true));
    await upload(item);
  }
  return (
    <div className="slot" id={"photo-" + angle}>
      <div className="pair">
        <strong className="angle">{tr(angle)}</strong>
        <small>
          {uploading
            ? tr("Sending…")
            : pending
              ? tr("Pending")
              : photo
                ? tr("Saved")
                : angles.slice(4).includes(angle)
                  ? tr("Optional")
                  : ""}
        </small>
      </div>
      {photo && <Preview key={photo.id} id={photo.id} caption={tr(phase) + " · " + tr(angle)} />}
      <div className="capture-row">
        <label className="capture">
          <Camera size={17} />
          {photo ? tr("Retake") : tr("Camera")}
          <input
            type="file"
            aria-label={(photo ? tr("Retake ") : tr("Camera ")) + tr(angle)}
            capture="environment"
            accept="image/jpeg,image/png,image/webp"
            disabled={!ready || uploading || !!pending}
            onChange={choose}
          />
        </label>
        <label className="capture" title={tr("Choose from device")}>
          <ImagePlus size={18} />
          <input
            type="file"
            aria-label={tr("Photo ") + tr(angle) + tr(" from device")}
            accept="image/jpeg,image/png,image/webp"
            disabled={!ready || uploading || !!pending}
            onChange={choose}
          />
        </label>
      </div>
      {error && (
        <small role="alert" className="red">
          {tr(error)}
        </small>
      )}
      {pending && !uploading && (
        <>
          <LocalPreview file={pending.file} angle={angle} />
          {localOnly && (
            <small role="alert" className="red">
              {tr("This file could not be stored locally. Keep the window open until it uploads.")}
            </small>
          )}
          {differentSlot ? (
            <small className="red">
              {tr(
                "The saved angle changed. Review the saved photo before discarding this local copy.",
              )}
            </small>
          ) : (
            needsReview && (
              <small>
                {tr(
                  "The booking changed. Check this photo against the current car and customer before retrying.",
                )}
              </small>
            )
          )}
          <div className="pair">
            {!differentSlot && (
              <button
                type="button"
                className="link"
                onClick={() => upload({ ...pending, revision: booking.revision })}
              >
                {needsReview ? tr("Review and retry") : tr("Retry")}
              </button>
            )}
            <button
              type="button"
              className="link red"
              onClick={async () => {
                if (!window.confirm(tr("Discard this unsent photo from this device?"))) return;
                if (!localOnly) {
                  try {
                    await del(queueKey);
                  } catch {
                    setError(tr("Could not remove the local file."));
                    return;
                  }
                }
                setPending(undefined);
                setError("");
                waiting(angle, false);
              }}
            >
              {tr("Discard")}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export function InspectionPanel({
  b,
  data,
  commit,
  busy,
  done,
}: ViewProps & ActionProps & { b: Booking }) {
  const tr = useText();

  const phase = b.status === "confirmed" ? "pickup" : "return";
  const car = data.vehicles.find((v) => v.id === b.vehicleId)!;
  const [replacement, setReplacement] = useState("");
  const alternatives = data.vehicles.filter(
    (v) =>
      !v.needsClearance &&
      v.id !== car.id &&
      !b.previous.some((a) => a.vehicleId === v.id) &&
      !data.bookings.some((r) => r.vehicleId === v.id && r.status === "out") &&
      freeFor(data.bookings, v.id, data.asOf, Date.parse(b.end), undefined, b.turnaround),
  );
  const [photos, setPhotos] = useState(b.photos);
  const [waiting, setWaiting] = useState<Partial<Record<Angle, boolean>>>({});
  const markWaiting = useCallback(
    (angle: Angle, pending: boolean) => setWaiting((prev) => ({ ...prev, [angle]: pending })),
    [],
  );
  const key = [data.actor.id, b.id, b.vehicleId, phase].join("/");
  const complete = angles
    .slice(0, 4)
    .every((a) => photos.some((p) => p.phase === phase && p.angle === a));
  const exterior = angles.slice(0, 4);
  const saved = exterior.filter(
    (angle) => waiting[angle] === false && photos.some((p) => p.angle === angle && p.phase === phase),
  );
  function jumpToPhoto(angle: Angle) {
    const slot = document.getElementById("photo-" + angle);
    const target = slot?.querySelector<HTMLElement>("input:enabled,button:enabled");
    target?.focus({ preventScroll: true });
    slot?.scrollIntoView({ block: "center" });
  }
  const uploading = angles.some((angle) => waiting[angle] !== false);
  const ownerNeeded = !complete && data.settings.guided && data.actor.role !== "owner";
  const [draftReady, setDraftReady] = useState(false);
  const [draftMessage, setDraftMessage] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const draftKey = key + "/draft";
  useEffect(() => {
    let active = true;
    get<Record<string, string>>(draftKey)
      .then((draft) => {
        if (!active || !draft || !form.current) return;
        for (const field of ["odometer", "fuel", "notes", "exception"]) {
          const input = form.current.elements.namedItem(field);
          if (input && "value" in input) input.value = draft[field] ?? "";
        }
        setDraftMessage(
          "Draft restored from this device. Check the vehicle and readings before confirming.",
        );
      })
      .catch(() => {
        if (active) setDraftMessage("This browser cannot store a draft.");
      })
      .finally(() => {
        if (active) setDraftReady(true);
      });
    return () => {
      active = false;
    };
  }, [draftKey]);
  function remember(e: FormEvent<HTMLFormElement>) {
    if (!draftReady) return;
    const values = Object.fromEntries(new FormData(e.currentTarget));
    void set(draftKey, values).catch(() =>
      setDraftMessage("Unable to save this draft on your device."),
    );
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = new FormData(e.currentTarget);
    const inspection = {
      odometer: Number(fields.get("odometer")),
      fuel: Number(fields.get("fuel")),
      notes: fields.get("notes"),
      exception: fields.get("exception") ?? "",
      photos: photos.filter((p) => p.phase === phase).map((p) => p.id),
    };
    if (
      await commit("transition", {
        id: b.id,
        revision: b.revision,
        action: phase,
        inspection,
        replacement: replacement || undefined,
      })
    ) {
      await del(draftKey).catch(() => {});
      done(
        replacement
          ? tr("Replacement assigned · Record its pickup inspection")
          : phase === "pickup"
            ? tr("Pickup inspection saved")
            : tr("Returned · Clear the car in Fleet when ready"),
      );
    }
  }
  return (
    <div className="stack">
      <div className="car-line">
        <CarName vehicle={car} />
      </div>
      <h3>
        {phase === "pickup" ? tr("Pickup") : tr("Return")} · {b.title}
      </h3>
      <div className="photo-guide">
        <div className="pair">
          <strong>{tr("Exterior views")}</strong>
          <small role="status">
            {saved.length} {tr("of 4 saved")}
          </small>
        </div>
        <div>
          {exterior.map((angle, i) => (
            <button
              key={angle}
              type="button"
              className={saved.includes(angle) ? "stored" : ""}
              onClick={() => jumpToPhoto(angle)}
              title={
                tr("Go to ") +
                tr(angle) +
                tr(" photo") +
                (saved.includes(angle) ? tr(", saved") : waiting[angle] ? tr(", pending") : "")
              }
            >
              {saved.includes(angle) ? <Check size={16} /> : <span>{i + 1}</span>}
              {tr(angle)}
              <b className="visually-hidden">
                {" "}
                {tr("photo")}
                {saved.includes(angle) ? tr(", saved") : waiting[angle] ? tr(", pending") : ""}
              </b>
            </button>
          ))}
        </div>
      </div>
      <div className="comparison">
        {angles.map((angle) => (
          <Slot
            key={angle}
            angle={angle}
            booking={b}
            staff={data.actor.id}
            phase={phase}
            queueKey={key + "/" + angle}
            photo={photos.find((p) => p.phase === phase && p.angle === angle)}
            waiting={markWaiting}
            save={(photo) =>
              setPhotos((prev) => [
                ...prev.filter((p) => p.phase !== phase || p.angle !== angle),
                photo,
              ])
            }
          />
        ))}
      </div>
      {phase === "return" && (
        <details>
          <summary>{tr("Compare with pickup")}</summary>
          <Comparison photos={photos} inspections={b.inspections} zone={data.actor.zone} />
        </details>
      )}
      {uploading && (
        <small role="status">
          {tr("Finish or discard pending photos before confirming this inspection.")}
        </small>
      )}
      {draftMessage && <small role="status">{tr(draftMessage)}</small>}
      <form className="stack" ref={form} onChange={remember} onSubmit={submit}>
        <fieldset className="stack readings" disabled={!draftReady || busy}>
          <div className="prices">
            <label>
              {tr("Odometer (km)")}
              <input
                name="odometer"
                type="number"
                min={b.inspections[0]?.odometer ?? 0}
                max={9999999}
                required
              />
            </label>
            <label>
              {tr("Fuel (%)")}
              <input name="fuel" type="number" min="0" max="100" required />
            </label>
          </div>
          <label>
            {tr("Condition notes")}
            <textarea
              name="notes"
              maxLength={500}
              placeholder={tr("Visible damage or other findings")}
            />
          </label>
          {ownerNeeded && (
            <p className="error">
              {tr("Save all four exterior angles or ask the owner to document an exception.")}
            </p>
          )}
          {!complete && !ownerNeeded && (
            <label>
              {tr("Reason for missing exterior photos")}
              <input name="exception" required maxLength={240} />
            </label>
          )}
        </fieldset>
        {phase === "return" && Date.parse(b.end) > data.asOf && (
          <label>
            {tr("After return")}
            <select value={replacement} onChange={(e) => setReplacement(e.target.value)}>
              <option value="">{tr("End the rental")}</option>
              {alternatives.map((v) => (
                <option key={v.id} value={v.id}>
                  {tr("Swap to")} {v.model} · {v.plate}
                </option>
              ))}
            </select>
          </label>
        )}
        {replacement && (
          <small>
            {tr(
              "This car goes to clearance. Record a pickup inspection on the replacement under the same agreement and deposit.",
            )}
          </small>
        )}
        <button className="primary" disabled={busy || uploading || ownerNeeded || !draftReady}>
          <Check />
          {tr.locale === "fr"
            ? "Confirmer l’inspection de " + tr(phase)
            : tr("Confirm ") + phase + tr(" inspection")}
        </button>
      </form>
    </div>
  );
}
