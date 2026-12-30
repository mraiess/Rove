export const currencyCodes = ["MAD", "EUR", "USD", "GBP"] as const;
export type Terms = {
  currency: (typeof currencyCodes)[number];
  rental: number;
  advance: number;
  deposit: number;
  conditions: string;
};
export const movementNames = {
  rental: "Rental payment",
  rentalRefund: "Rental refund",
  collect: "Deposit received",
  refund: "Deposit refund",
  review: "Retention requested",
  approve: "Retention approved",
  decline: "Retention declined",
  reverse: "Correction",
};
export type Movement = {
  id: string;
  kind: keyof typeof movementNames;
  amount: number;
  method: string;
  note: string;
  target: string | null;
  recordedAt: string;
  staff: string;
};

export function balances(entries: Movement[]) {
  const resolved = new Set(entries.map((e) => e.target));
  const reversed = new Set(entries.filter((e) => e.kind === "reverse").map((e) => e.target));
  const net = { collected: 0, refunded: 0, rental: 0, retained: 0, pending: 0 };
  for (const entry of entries) {
    if (reversed.has(entry.id)) continue;
    const n = entry.amount;
    switch (entry.kind) {
      case "rental":
        net.rental += n;
        break;
      case "rentalRefund":
        net.rental -= n;
        break;
      case "collect":
        net.collected += n;
        break;
      case "refund":
        net.refunded += n;
        break;
      case "approve":
        net.retained += n;
        break;
      case "review":
        if (!resolved.has(entry.id)) net.pending += n;
        break;
    }
  }
  const held = net.collected - net.refunded - net.retained;
  return { ...net, held, available: held - net.pending };
}

export function display(amount: number, currency: string, locale = "en") {
  return new Intl.NumberFormat(locale === "fr" ? "fr-FR" : "en-GB", {
    style: "currency",
    currency,
    currencyDisplay: "code",
  }).format(amount / 100);
}
export function minor(value: FormDataEntryValue | null) {
  const raw = String(value ?? "")
    .trim()
    .replace(",", ".");
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(raw)) return -1;
  const [whole, decimal = ""] = raw.split(".");
  return Number(whole) * 100 + Number(decimal.padEnd(2, "0"));
}

// Stable references use the append-only posting order within a booking.
// Staff and customer statements share these references without exposing internal notes.
export function entryReference(reference: string, ledger: Movement[], entry: Movement, locale = "en") {
  const label = (id: string) =>
    "#" + reference + "-" + String(ledger.findIndex((item) => item.id === id) + 1).padStart(2, "0");
  return (
    label(entry.id) +
    (entry.target ? (locale === "fr" ? " · Pour " : " · For ") + label(entry.target) : "")
  );
}

export function depositState(b: { status: string; terms: Terms | null; ledger: Movement[] }) {
  const totals = balances(b.ledger);
  const closed = b.status === "returned" || b.status === "cancelled";
  const settle = closed ? totals.available : 0;
  const collect = closed ? 0 : Math.max(0, (b.terms?.deposit ?? 0) - totals.collected);
  return { ...totals, settle, collect };
}
