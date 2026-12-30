import type { DateTime } from "luxon";
import {
  agencyTime,
  blocks,
  fieldTime,
  freeFor,
  localTime,
  type Workspace,
  type Booking,
  type Vehicle,
} from "./types";
import { depositState } from "./money";

export const states = {
  available: "Available",
  out: "On rent",
  reserved: "Reserved",
  service: "Service",
  clearance: "Needs clearance",
};
export type FleetState = keyof typeof states;
export const fleetKeys = Object.keys(states) as FleetState[];

export function vehicleSchedule(data: Workspace, car: Vehicle) {
  const activity = data.bookings.filter((b) => b.vehicleId === car.id && blocks(b.status));
  const rental = activity.find((b) => b.status === "out");
  const current =
    rental ??
    activity.find((b) => Date.parse(b.start) <= data.asOf && Date.parse(b.blockedUntil) > data.asOf);
  const next = activity
    .filter((b) => b !== current && Date.parse(b.start) > data.asOf)
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))[0];
  const state: FleetState = car.needsClearance
    ? "clearance"
    : !current
      ? "available"
      : current.status === "out"
        ? "out"
        : current.status === "maintenance" || Date.parse(current.end) <= data.asOf
          ? "service"
          : "reserved";
  return { car, activity, current, next, state };
}

export function fleetNow(data: Workspace) {
  const rows = data.vehicles.map((car) => vehicleSchedule(data, car));
  const groups = fleetKeys.map((key) => ({
    key,
    label: states[key],
    count: rows.filter((r) => r.state === key).length,
  }));
  return { rows, groups };
}

export function validPeriod(start: string, end: string, zone: string) {
  const from = localTime(start, zone),
    until = localTime(end, zone);
  const valid =
    from.isValid &&
    until.isValid &&
    +until > +from &&
    fieldTime(from) === start &&
    fieldTime(until) === end &&
    from.getPossibleOffsets().length === 1 &&
    until.getPossibleOffsets().length === 1;
  return { from, until, valid };
}
export function eligibleCars(
  data: Workspace,
  start: number,
  end: number,
  turnaround: number,
  except?: string,
  service = false,
) {
  const late = new Set(
    data.bookings
      .filter((b) => b.status === "out" && Date.parse(b.end) <= data.asOf)
      .map((b) => b.vehicleId),
  );
  return data.vehicles.filter(
    (car) =>
      (service || (!car.needsClearance && (start > data.asOf || !late.has(car.id)))) &&
      freeFor(data.bookings, car.id, start, end, except, turnaround),
  );
}

export const taskTime = (b: Booking) => (b.status === "out" ? b.end : b.start);
export function tasks(data: Workspace) {
  return data.bookings
    .filter((b) => b.status === "confirmed" || b.status === "out")
    .sort((a, b) => Date.parse(taskTime(a)) - Date.parse(taskTime(b)));
}

export function daily(data: Workspace) {
  const now = agencyTime(data.actor.zone, data.asOf);
  const tomorrow = now.startOf("day").plus({ days: 1 });
  const rentals = data.bookings.filter((b) => b.status === "out");
  const late = rentals.filter((b) => Date.parse(b.end) <= data.asOf);
  const blocked = data.vehicles.filter((v) => v.needsClearance);
  const waiting = data.bookings.filter((b) => b.requests.some((r) => !r.answer && !r.decision));
  const pickups = data.bookings.filter(
    (b) => b.status === "confirmed" && Date.parse(b.start) < +tomorrow,
  );
  const returns = rentals.filter((b) => Date.parse(b.end) < +tomorrow);
  const offers = data.bookings
    .filter((b) => b.status === "hold" || b.status === "quote")
    .sort((a, b) => Date.parse(a.expires!) - Date.parse(b.expires!));
  const affected = data.bookings.filter(
    (b) =>
      b.status === "confirmed" &&
      (late.some((l) => l.vehicleId === b.vehicleId) || blocked.some((c) => c.id === b.vehicleId)),
  );
  const review = data.bookings.flatMap((b) => {
    const { pending, settle } = depositState(b);
    return pending || settle ? [{ b, pending, settle }] : [];
  });
  const attention = affected.length + waiting.length + blocked.length + review.length + late.length;
  return {
    now,
    tomorrow,
    late,
    blocked,
    waiting,
    pickups,
    returns,
    offers,
    affected,
    review,
    attention,
  };
}

export function dayPlan(data: Workspace, day: DateTime) {
  const begin = +day.startOf("day");
  const end = +day.startOf("day").plus({ days: 1 });
  const inside = (at: string) => Date.parse(at) >= begin && Date.parse(at) < end;
  const pickups = data.bookings.filter((b) => b.status === "confirmed" && inside(b.start));
  const returns = data.bookings
    .filter((b) => (b.status === "out" || b.status === "confirmed") && inside(b.end))
    .sort((a, b) => Date.parse(a.end) - Date.parse(b.end));
  // Count a car only once, even with back-to-back bookings. Open work left
  // over from yesterday is shown separately in the due queue.
  const occupied = data.bookings.filter(
    (b) => blocks(b.status) && Date.parse(b.start) < end && Date.parse(b.blockedUntil) > begin,
  );
  const cars = new Set(occupied.map((b) => b.vehicleId)).size;
  return { day, pickups, returns, occupied, cars };
}
