import { test, expect } from "vitest";
import { eligibleCars, validPeriod, fleetNow, dayPlan, daily } from "../lib/dispatch";
import { localTime, type Booking, type Workspace } from "../lib/types";
import { tripCalendar } from "../lib/trip-calendar";

const booking = (
  status: Booking["status"],
  start: string,
  end: string,
  minuteBuffer = 0,
  vehicleId = "A",
) =>
  ({
    id: start,
    status,
    start,
    end,
    blockedUntil: new Date(Date.parse(end) + minuteBuffer * 60000).toISOString(),
    vehicleId,
    ledger: [],
    requests: [],
    turnaround: minuteBuffer,
  }) as unknown as Booking;
const desk = (...bookings: Booking[]) =>
  ({
    actor: { zone: "Europe/Paris" },
    asOf: Date.parse("2030-01-01T11:00Z"),
    vehicles: [{ id: "A" }, { id: "B", needsClearance: true }],
    bookings,
  }) as unknown as Workspace;

test("day counts include each car once and separate due tasks from future returns", () => {
  const data = desk(
    booking("confirmed", "2030-01-01T12:00Z", "2030-01-01T14:00Z"),
    booking("hold", "2030-01-01T14:00Z", "2030-01-01T23:00Z", 15),
    booking("quote", "2030-01-01T14:00Z", "2030-01-01T23:00Z", 0, "B"),
  );
  const day = localTime("2030-01-01", "Europe/Paris");
  expect(dayPlan(data, day)).toMatchObject({
    cars: 1,
    occupied: [{}, {}],
    pickups: [{}],
    returns: [{}],
  });
  expect(dayPlan(data, day.plus({ days: 1 }))).toMatchObject({ cars: 1, pickups: [], returns: [] });
  expect(daily(data)).toMatchObject({ pickups: [{}], returns: [] });
  expect(fleetNow(data).rows.map((r) => r.state)).toEqual(["available", "clearance"]);
});
test("finder checks both cleaning windows, late cars, clearance and local clock changes", () => {
  const data = desk(booking("maintenance", "2030-01-01T12:00Z", "2030-01-01T13:00Z", 30));
  const available = (start: string, end: string) =>
    eligibleCars(
      data,
      Date.parse("2030-01-01T" + start + "Z"),
      Date.parse("2030-01-01T" + end + "Z"),
      30,
    );
  expect(available("11:00", "11:30")).toHaveLength(1);
  expect(available("11:00", "11:31")).toHaveLength(0);
  expect(available("13:29", "15:00")).toHaveLength(0);
  expect(available("13:30", "15:00")).toHaveLength(1);
  const late = desk(booking("out", "2029-12-31T12:00Z", "2030-01-01T09:00Z"));
  expect(eligibleCars(late, late.asOf, late.asOf + 3600000, 0)).toEqual([]);
  expect(validPeriod("2026-03-29T02:30", "2026-03-29T05:00", "Europe/Paris").valid).toBe(false);
  expect(validPeriod("2026-10-25T02:30", "2026-10-25T05:00", "Europe/Paris").valid).toBe(false);
});
test("a trip event contains only the private UTC schedule and keeps its ID after edits", () => {
  const b = {
    ...booking("confirmed", "2030-01-01T10:00+01:00", "2030-01-02T10:00+01:00"),
    revision: 2,
    reference: "1248",
    title: "Private name",
    instructions: "Private directions",
    phone: "Private number",
    token: "Private token",
  };
  const ics = tripCalendar(b, new Date("2030-01-01T08:00Z"));
  expect(ics).toContain(
    "DTSTAMP:20300101T080000Z\r\nDTSTART:20300101T090000Z\r\nDTEND:20300102T090000Z",
  );
  expect(ics).not.toContain("Private ");
  expect(ics).toContain("UID:rental-1248@rove.local\r\nSEQUENCE:2");
  expect(tripCalendar({ ...b, status: "out", revision: 3 })).toContain(
    "UID:rental-1248@rove.local\r\nSEQUENCE:3",
  );
  expect(() => tripCalendar({ ...b, reference: "1\r\nATTENDEE:x" })).toThrow();
  expect(() => tripCalendar({ ...b, status: "cancelled" })).toThrow();
});
