import { expect, test } from "vitest";
import { translator } from "../lib/i18n";
import { display } from "../lib/money";
import { tripCalendar } from "../lib/trip-calendar";

test("dates and amounts use the chosen language without modifying the agreement", () => {
  const booking = {
    start: "2040-03-20T08:30:00Z",
    end: "2040-03-22T08:30:00Z",
    status: "confirmed" as const,
    reference: "12",
    revision: 4,
  };
  const date = new Date("2040-03-01T00:00:00Z");
  const english = tripCalendar(booking, date, "en");
  const french = tripCalendar(booking, date, "fr");
  expect(french).toContain("SUMMARY:Location de voiture n°12");
  expect(french.replace("Location de voiture n°", "Car rental #")).toBe(english);
  expect(display(123450, "MAD", "fr").replace(/\s/g, " ")).toBe("1 234,50 MAD");
  expect(display(123450, "MAD", "en").replace(/\s/g, " ")).toBe("MAD 1,234.50");
});
test("interface messages and row errors keep arbitrary identifiers intact", () => {
  const fr = translator("fr");
  expect(fr("Row 42 · Plate AB-482 is assigned to a different vehicle.")).toBe(
    "Ligne 42 · La plaque AB-482 est attribuée à un autre véhicule.",
  );
  expect(fr("Pickup inspection · TX 45")).toBe("Inspection au départ · TX 45");
  expect(fr("This car is already reserved. Choose another car or change the dates.")).toContain(
    "déjà réservé",
  );
  expect(fr.category("Pickup")).toBe("Pickup");
  expect(fr("constructor")).toBe("constructor");
  expect(translator("en")("Demander un devis")).toBe("Request a quote");
  expect(fr(" · Deposit ")).toBe(" · Caution ");
});

test("bilingual fleet categories share filter keys and preserve custom labels", async () => {
  const { categoryKey } = await import("../lib/i18n");
  for (const [fr, en] of [
    ["Compacte", "Compact"],
    ["Berline", "Sedan"],
    ["Utilitaire", "Van"],
    ["Citadine", "City car"],
    ["À hayon", "Hatchback"],
  ]) {
    expect(categoryKey(fr)).toBe(categoryKey(en));
    expect(translator("fr").category(en)).toBe(fr);
    expect(translator("en").category(fr)).toBe(en);
  }
  expect(categoryKey("Custom class")).toBe("Custom class");
});
