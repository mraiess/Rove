import Image from "next/image";
import { useState } from "react";
import { useText } from "@/components/appearance";
import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { CarFront, ChevronRight, X } from "lucide-react";
import type { Booking, Result, Status, Vehicle } from "@/lib/types";
import { display, balances } from "@/lib/money";
import { localTime, statuses } from "@/lib/types";

export type Commit = (action: string, input: object, photo?: File) => Promise<Result | null>;
export type Panel =
  | { kind: "manifest"; date: string; mode: import("./charts").ManifestMode }
  | {
      kind: "new";
      vehicleId?: string;
      date?: string;
      service?: boolean;
      start?: string;
      end?: string;
      repeat?: Pick<Booking, "title" | "phone">;
    }
  | { kind: "details"; booking: Booking }
  | { kind: "edit"; booking: Booking }
  | { kind: "ledger"; booking: Booking }
  | { kind: "share"; booking: Booking }
  | { kind: "inspect"; booking: Booking }
  | { kind: "compare"; booking: Booking }
  | { kind: "extend"; booking: Booking }
  | { kind: "car" | "editPhoto"; vehicle: Vehicle }
  | {
      kind:
        | "drafts"
        | "settings"
        | "transfer"
        | "activity"
        | "addCar"
        | "invite"
        | "account"
        | "security"
        | "search";
    };

export function Brand() {
  return (
    <div className="brand">
      <span className="logo" aria-hidden>
        <i />
        <i />
        <i />
      </span>
      Rove
    </div>
  );
}

export function Thumb({
  vehicle,
}: {
  vehicle: Pick<Vehicle, "picture"> & { photoId?: string | null; catalogueImage?: string | null };
}) {
  const src = vehicle.photoId
    ? "/api/v1/vehicle-photo?size=thumb&id=" + vehicle.photoId
    : vehicle.catalogueImage;
  const [failed, setFailed] = useState<string>();
  if (src && failed !== src)
    return (
      <span className="thumb fleet-thumb" aria-hidden>
        <Image src={src} unoptimized alt="" width={150} height={100} onError={() => setFailed(src)} />
      </span>
    );
  const index = vehicle.picture;
  if (index === null)
    return (
      <span className="thumb placeholder">
        <CarFront size={32} />
      </span>
    );
  return (
    <span
      aria-hidden
      className="thumb"
      style={{ backgroundPosition: (index % 3) * 50 + "% " + Math.floor(index / 3) * 50 + "%" }}
    />
  );
}
export function CarName({ vehicle, showThumb = true }: { vehicle: Vehicle; showThumb?: boolean }) {
  return (
    <>
      {showThumb && <Thumb vehicle={vehicle} />}
      <span className="car-name">
        <strong>{vehicle.model}</strong>
        <small>{vehicle.plate}</small>
      </span>
    </>
  );
}
export function Badge({ status }: { status: Status }) {
  const tr = useText();

  return (
    <span className={"badge " + status}>
      <i />
      {tr(statuses[status])}
    </span>
  );
}
export function Modal({
  title,
  close,
  children,
  busy = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  busy?: boolean;
}) {
  const tr = useText();

  const titleId = useId();
  const ref = useRef<HTMLDialogElement>(null);
  // Close while the dialog is still connected so the browser restores focus.
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      onClick={(e) => {
        if (e.target === ref.current && !busy) close();
      }}
    >
      <div className="dialog-inner">
        <div className="dialog-head">
          <h2 id={titleId}>{title}</h2>
          <button aria-label={tr("Close")} className="icon" disabled={busy} onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Range({ booking, zone }: { booking: Booking; zone: string }) {
  const tr = useText();

  const date = ["returned", "cancelled", "expired"].includes(booking.status)
    ? "d LLL yyyy, HH:mm"
    : "d LLL, HH:mm";
  return (
    <>
      {localTime(booking.start, zone).setLocale(tr.locale).toFormat(date)} –{" "}
      {localTime(booking.end, zone).setLocale(tr.locale).toFormat(date)}
    </>
  );
}
export function BookingRow({
  details = false,
  booking,
  vehicle,
  zone,
  open,
}: {
  details?: boolean;
  booking: Booking;
  vehicle: Vehicle;
  zone: string;
  open: () => void;
}) {
  const tr = useText();

  return (
    <button className={"list-row" + (details ? " reservation-row" : "")} onClick={open}>
      {details && <Thumb vehicle={vehicle} />}
      <span className="list-copy">
        <strong>{booking.title}</strong>
        <small>
          #{booking.reference} · {vehicle.model} · {vehicle.plate}
        </small>
        <small>
          <Range booking={booking} zone={zone} />
        </small>
      </span>
      {details && (
        <span className="booking-price">
          {booking.expires && ["quote", "hold"].includes(booking.status) ? (
            <>
              <strong>
                {tr("Expires")}{" "}
                {localTime(booking.expires, zone).setLocale(tr.locale).toFormat("d LLL, HH:mm")}
              </strong>
              <small>
                {booking.alternatives.length
                  ? booking.alternatives.length + 1 + tr(" vehicle options")
                  : tr("1 vehicle")}
              </small>
            </>
          ) : booking.terms ? (
            <>
              <strong>{display(booking.terms.rental, booking.terms.currency, tr.locale)}</strong>
              <small>
                {display(balances(booking.ledger).held, booking.terms.currency, tr.locale)}{" "}
                {tr("held")}
              </small>
            </>
          ) : (
            <small>{booking.service ? tr("Service") : tr("Unpriced")}</small>
          )}
        </span>
      )}
      <Badge status={booking.status} />
      <ChevronRight size={17} />
    </button>
  );
}
