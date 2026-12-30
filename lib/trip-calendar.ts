import type { Booking } from "./types";

type Schedule = Pick<Booking, "reference" | "revision" | "status" | "start" | "end">;
const utc = (date: Date) => date.toISOString().slice(0, 19).replace(/[-:]/g, "") + "Z";

// Keep the export independent of link credentials and user-entered text.
// A stable event ID lets calendar apps recognise a revised return time.
export function tripCalendar(b: Schedule, now = new Date(), locale = "en") {
  if (
    !["confirmed", "out"].includes(b.status) ||
    !/^\d+$/.test(b.reference) ||
    !Number.isSafeInteger(b.revision) ||
    !(Date.parse(b.start) < Date.parse(b.end))
  )
    throw new Error("Invalid trip schedule");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Rove//Rental schedule//EN",
    "BEGIN:VEVENT",
    "UID:rental-" + b.reference + "@rove.local",
    "SEQUENCE:" + b.revision,
    "DTSTAMP:" + utc(now),
    "DTSTART:" + utc(new Date(b.start)),
    "DTEND:" + utc(new Date(b.end)),
    (locale === "fr" ? "SUMMARY:Location de voiture n°" : "SUMMARY:Car rental #") + b.reference,
    "CLASS:PRIVATE",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
