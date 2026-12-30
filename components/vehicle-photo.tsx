import Image from "next/image";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Camera, ImagePlus, Pencil, Trash2, Undo2 } from "lucide-react";
import { useText } from "./appearance";
import type { ActionProps, ViewProps } from "./operations";
import type { Vehicle } from "@/lib/types";

const accept = "image/jpeg,image/png,image/webp";
const savedSrc = (id: string) => "/api/v1/vehicle-photo?id=" + id;

export function VehiclePhotoDetail({
  vehicle,
  owner,
  open,
}: {
  vehicle: Vehicle;
  owner: boolean;
  open: ViewProps["open"];
}) {
  const tr = useText();
  if (!owner && !vehicle.photoId) return null;
  return (
    <div className="fleet-photo-detail">
      {vehicle.photoId && (
        <Image
          className="fleet-photo-preview"
          src={savedSrc(vehicle.photoId)}
          width={480}
          height={250}
          alt={vehicle.model}
          unoptimized
        />
      )}
      {owner && (
        <button type="button" className="link" onClick={() => open({ kind: "editPhoto", vehicle })}>
          {vehicle.photoId ? <Pencil /> : <ImagePlus />}
          {vehicle.photoId ? tr("Edit photo") : tr("Add a photo")}
        </button>
      )}
    </div>
  );
}

export function VehiclePhotoForm({
  vehicle,
  commit,
  done,
  busy,
}: ActionProps & { vehicle?: Vehicle }) {
  const tr = useText();
  const picker = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const [choice, choose] = useState<{ file: File; src: string }>();
  const [remove, setRemove] = useState(false);
  const [error, warn] = useState("");
  const [checking, check] = useState(false);
  const previous = vehicle?.photoId;
  const src = choice?.src ?? (previous && !remove ? savedSrc(previous) : null);
  useEffect(
    () => () => {
      if (choice) URL.revokeObjectURL(choice.src);
    },
    [choice],
  );

  function select(file?: File) {
    if (!file || busy || checking) return;
    if (file.size > 8388608) return warn("Choose a photo up to 8 MB.");
    if (!file.size || !accept.split(",").includes(file.type))
      return warn("Use a valid JPEG, PNG or WebP photo.");
    warn("");
    check(true);
    setRemove(false);
    choose({ file, src: URL.createObjectURL(file) });
  }
  function reset() {
    choose(undefined);
    setRemove(false);
    warn("");
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || checking || error) return;
    if (vehicle) {
      if (!choice && !remove) return;
      const data = {
        vehicleId: vehicle.id,
        previous: vehicle.photoId,
        action: remove ? "remove" : "replace",
      };
      if (await commit("vehicle-photo", data, choice?.file))
        done(tr(remove ? "Vehicle photo removed" : "Vehicle photo saved"));
    } else {
      const values = Object.fromEntries(new FormData(event.currentTarget));
      if (await commit("vehicles", values, choice?.file)) done(tr("Vehicle added"));
    }
  }
  return (
    <form
      className={"stack fleet-photo-form" + (vehicle ? "" : " new-vehicle")}
      onSubmit={save}
      aria-busy={busy}
    >
      {vehicle && (
        <h3>
          {vehicle.model} · {vehicle.plate}
        </h3>
      )}
      <section className="fleet-photo-picker" aria-label={tr("Photo")}>
        {src ? (
          <Image
            loading="eager"
            key={src}
            className="fleet-photo-preview"
            unoptimized
            src={src}
            alt={tr("Vehicle photo preview")}
            width={480}
            height={250}
            onLoad={() => check(false)}
            onError={() => {
              check(false);
              if (choice) {
                choose(undefined);
                warn("Use a valid JPEG, PNG or WebP photo.");
              } else {
                warn("The photo changed. Reopen the vehicle to see the latest version.");
              }
            }}
          />
        ) : (
          <div className="fleet-photo-empty">
            <ImagePlus aria-hidden />
            <div>
              <strong>{tr("Vehicle photo")}</strong> {!vehicle && <small>{tr("Optional")}</small>}
            </div>
          </div>
        )}
        <div className="fleet-photo-actions">
          <input
            hidden
            disabled={busy}
            type="file"
            ref={picker}
            accept={accept}
            aria-label={tr("Vehicle photo")}
            onChange={(e) => {
              select(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <button
            disabled={busy || checking}
            type="button"
            className="outline"
            onClick={() => picker.current?.click()}
          >
            <ImagePlus />
            {tr(src ? "Replace photo" : "Add a photo")}
          </button>
          <input
            hidden
            disabled={busy}
            type="file"
            ref={camera}
            accept={accept}
            capture="environment"
            aria-label={tr("Camera")}
            onChange={(e) => {
              select(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <button
            disabled={busy || checking}
            className="outline fleet-camera"
            type="button"
            onClick={() => camera.current?.click()}
          >
            <Camera />
            {tr("Take a photo")}
          </button>
          {choice || remove || error ? (
            <button disabled={busy || checking} type="button" className="link" onClick={reset}>
              <Undo2 />
              {tr(choice && !previous && !error ? "Remove photo" : "Cancel")}
            </button>
          ) : previous ? (
            <button
              disabled={busy}
              type="button"
              className="link red"
              onClick={() => setRemove(true)}
            >
              <Trash2 />
              {tr("Remove photo")}
            </button>
          ) : null}
        </div>
        <small>{tr("JPEG, PNG or WebP · Up to 8 MB")}</small>
        <small>{tr("Visible to your team. Catalogue photos are managed separately.")}</small>
        {remove && <p role="status">{tr("Save to remove the photo from the fleet.")}</p>}
        {error && (
          <p className="error" role="alert">
            {tr(error)}
          </p>
        )}
      </section>
      {!vehicle && (
        <>
          <label>
            {tr("Make and model")}
            <input
              required
              name="model"
              pattern={".*\\S.*"}
              maxLength={80}
              placeholder={tr("e.g. Volkswagen Golf")}
            />
          </label>
          <label>
            {tr("License plate")}
            <input required name="plate" pattern={".*\\S.*"} maxLength={24} />
          </label>
          <label>
            {tr("Category")}
            <input
              required
              name="category"
              pattern={".*\\S.*"}
              list="categories"
              maxLength={30}
              placeholder={tr("e.g. Compact")}
            />
          </label>
          <datalist id="categories">
            {[tr("Compact"), tr("Sedan"), tr("SUV"), tr("Van")].map((c) => (
              <option key={c} value={c}>
                {tr.category(c)}
              </option>
            ))}
          </datalist>
        </>
      )}
      <button
        disabled={busy || checking || !!error || (!!vehicle && !choice && !remove)}
        className={remove ? "danger" : "primary"}
      >
        {busy ? tr("Saving…") : tr(vehicle ? "Save changes" : "Add vehicle")}
      </button>
    </form>
  );
}
