import { expect, test } from "vitest";
import { fieldTime, localTime } from "../lib/types";

test("agency time round-trips and identifies skipped and ambiguous wall times", () => {
  const zone = "America/New_York";
  const time = localTime("2026-11-01T01:30", zone);
  expect(time.getPossibleOffsets()).toHaveLength(2);
  expect(fieldTime(localTime("2026-03-08T02:30", zone))).not.toBe("2026-03-08T02:30");
  const casablanca = localTime("2026-12-29T09:00", "Africa/Casablanca");
  expect(fieldTime(localTime(casablanca.toUTC().toISO()!, "Africa/Casablanca"))).toBe(
    "2026-12-29T09:00",
  );
});
