import type { Terms, Movement } from "./money";
import { DateTime, IANAZone } from "luxon";
import { tz } from "moment-timezone";

// Browser and host time zone databases can disagree about upcoming clock changes.
// Use the same pinned IANA data when interpreting wall times on both sides.
class AgencyZone extends IANAZone {
  override offset(timestamp: number) {
    const rules = tz.zone(this.name);
    return rules ? -rules.utcOffset(timestamp) : super.offset(timestamp);
  }
}
export function agencyTime(zone: string, ms: number) {
  return DateTime.fromMillis(ms, { zone: new AgencyZone(zone) });
}

export type Actor = {
  hasPassword?: boolean;
  recoveryCreated?: string | null;
  id: string;
  agency: string;
  company: string;
  name: string;
  role: "owner" | "employee";
  demo: boolean;
  zone: string;
};
export type Vehicle = {
  id: string;
  model: string;
  plate: string;
  category: string;
  picture: number | null;
  photoId: string | null;
  needsClearance: boolean;
  returnRevision: number;
};
export const statuses = {
  confirmed: "Confirmed",
  quote: "Quote",
  out: "On rent",
  hold: "On hold",
  maintenance: "Maintenance",
  returned: "Returned",
  cancelled: "Cancelled",
  expired: "Expired",
};
export type Status = keyof typeof statuses;
export const angles = ["front", "right", "back", "left", "interior", "detail"] as const;
export type Angle = (typeof angles)[number];
export type Phase = "pickup" | "return";
export type Photo = { id: string; phase: Phase; angle: Angle; takenAt: string };
export type Inspection = {
  id: string;
  reviewedAt: string | null;
  agreementRevision: number | null;
  phase: Phase;
  odometer: number;
  fuel: number;
  notes: string;
  exception: string;
  recordedAt: string;
};
export type Assignment = {
  vehicleId: string;
  model: string;
  plate: string;
  start: string;
  end: string;
  photos: Photo[];
  inspections: Inspection[];
};
export type Settings = {
  guided: boolean;
  version: number;
  turnaround: number;
  instructions: string;
  currency: Terms["currency"];
};
export type Alternative = { vehicleId: string; terms: Terms };
export type TripOption = {
  model: string;
  plate: string;
  picture: number | null;
  catalogueImage?: string | null;
  terms: Terms;
};
export type Booking = {
  assignedTo: string | null;
  handoverVersion: number;
  alternatives: Alternative[];
  service: boolean;
  turnaround: number;
  blockedUntil: string;
  instructions: string;
  previous: Assignment[];
  photos: Photo[];
  inspections: Inspection[];
  id: string;
  vehicleId: string;
  reference: string;
  title: string;
  phone: string;
  start: string;
  end: string;
  expires: string | null;
  returned: string | null;
  revision: number;
  status: Status;
  terms: Terms | null;
  linkExpiry: string | null;
  linkPausedUntil: string | null;
  requests: TripRequest[];
  ledger: Movement[];
  history: {
    alternatives: Alternative[];
    instructions: string;
    revision: number;
    start: string;
    end: string;
    status: Status;
    vehicleId: string;
    terms: Terms | null;
    recordedAt: string;
  }[];
};
export type Review = {
  rows: {
    plate: string;
    model: string;
    category: string;
    title: string;
    phone: string;
    start: string;
    end: string;
    currency: string;
    rental: number;
    deposit: number;
    held: number;
  }[];
  errors: string[];
};
export type HistoryPage = {
  bookings: Booking[];
  before: string | null;
};
export type RegisterDay = {
  date: string;
  currency: Terms["currency"];
  paid: number;
  refunded: number;
  collected: number;
  released: number;
  retained: number;
};
export type Workspace = {
  register?: RegisterDay[];
  historyBefore: string | null;
  focused?: Booking;
  version?: string;
  members: { id: string; name: string }[];
  settings: Settings;
  activity: {
    staff: string;
    time: string;
    action: string;
    reference: string | null;
    event: string | null;
  }[];

  asOf: number;
  actor: Actor;
  vehicles: Vehicle[];
  bookings: Booking[];
  team: { id: string; name: string; email: string | null; role: Actor["role"] }[];
  invites: { email: string; expires: string }[];
};
export type Result = {
  review?: Review;
  archive?: Pick<Workspace, "bookings" | "vehicles" | "activity">;
  id?: string;
  token?: string;
  code?: string;
};
export function blocks(status: Status) {
  return ["out", "confirmed", "maintenance", "hold"].includes(status);
}
export function localTime(value: string, zone: string) {
  return DateTime.fromISO(value, { zone: new AgencyZone(zone) });
}
export function fieldTime(time: DateTime) {
  return time.toFormat("yyyy-MM-dd'T'HH:mm");
}
export function freeFor(
  bookings: Booking[],
  vehicleId: string,
  start: number,
  end: number,
  except?: string,
  turnaround = 0,
) {
  return !bookings.some(
    (b) =>
      b.vehicleId === vehicleId &&
      b.id !== except &&
      blocks(b.status) &&
      Date.parse(b.start) < end + turnaround * 60000 &&
      Date.parse(b.blockedUntil) > start,
  );
}

export type TripRequest = {
  change: "pickup" | "extension" | null;
  desired: string | null;
  decision: "approved" | "declined" | "withdrawn" | null;
  resultRevision: number | null;
  id: string;
  inspectionId: string | null;
  subject: string | null;
  message: string;
  sentAt: string;
  answer: string | null;
  repliedAt: string | null;
};
export type Trip = {
  catalogueImage: string | null;
  alternatives: TripOption[];
  previous: Assignment[];
  photos: Photo[];
  inspections: Inspection[];
  company: string;
  zone: string;
  model: string;
  plate: string;
  picture: number | null;
  booking: Pick<
    Booking,
    | "instructions"
    | "revision"
    | "status"
    | "terms"
    | "start"
    | "end"
    | "returned"
    | "expires"
    | "reference"
  >;
  requests: TripRequest[];
  ledger: Movement[];
};
