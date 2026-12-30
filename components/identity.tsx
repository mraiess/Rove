"use client";
import Image from "next/image";
import { useState } from "react";
import { CarFront } from "lucide-react";
import type { Vehicle } from "@/lib/types";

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
