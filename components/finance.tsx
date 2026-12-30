import { useText } from "@/components/appearance";
import { WithHistory } from "./history";
import { useState, type FormEvent } from "react";
import { ChevronRight, ReceiptText } from "lucide-react";
import {
  balances,
  currencyCodes,
  depositState,
  entryReference,
  display,
  minor,
  movementNames,
  type Terms,
  type Movement,
} from "@/lib/money";
import { localTime, statuses, type Booking, type TripOption } from "@/lib/types";
import type { ActionProps, ViewProps } from "./operations";
import { Range, Thumb } from "./common";

export function OptionSelector({
  options,
  choice,
  select,
  disabled,
}: {
  options: TripOption[];
  choice: number;
  select: (choice: number) => void;
  disabled?: boolean;
}) {
  const tr = useText();

  return (
    <fieldset disabled={disabled} className="offer-list">
      <legend>{tr("Choose a vehicle")}</legend>
      {options.map((o, index) => (
        <label className="offer" key={o.plate}>
          <input type="radio" name="choice" checked={choice === index} onChange={() => select(index)} />
          <Thumb vehicle={o} />
          <span>
            <strong>
              {o.model} · {o.plate}
            </strong>
            <small>
              {display(o.terms.rental, o.terms.currency, tr.locale)} {tr("rental")}
            </small>
            <small>
              {display(o.terms.deposit, o.terms.currency, tr.locale)} {tr("deposit")}
            </small>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

export function PriceFields({
  terms,
  currency,
  prefix = "",
}: {
  prefix?: string;
  terms?: Terms | null;
  currency: Terms["currency"];
}) {
  const tr = useText();

  return (
    <div className="prices">
      <label>
        {tr("Currency")}
        <select name={prefix + "currency"} defaultValue={terms?.currency ?? currency}>
          {currencyCodes.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      {(["rental", "advance", "deposit"] as const).map((field) => (
        <label key={field}>
          {tr({ rental: "Rental total", advance: "Advance due", deposit: "Refundable deposit" }[field])}
          <input
            type="number"
            step="0.01"
            min="0"
            max="9999999.99"
            required
            name={prefix + field}
            defaultValue={terms ? (terms[field] / 100).toFixed(2) : field === "rental" ? "" : "0"}
          />
        </label>
      ))}
      <label className="wide">
        {tr("Rental terms")}
        <textarea
          name={prefix + "conditions"}
          rows={3}
          placeholder={tr("Mileage, fuel and cancellation terms")}
          maxLength={600}
          defaultValue={terms?.conditions}
        />
      </label>
    </div>
  );
}
export function parseTerms(fields: FormData, prefix = "") {
  return {
    currency: fields.get(prefix + "currency"),
    rental: minor(fields.get(prefix + "rental")),
    advance: minor(fields.get(prefix + "advance")),
    deposit: minor(fields.get(prefix + "deposit")),
    conditions: fields.get(prefix + "conditions"),
  };
}

export function Summary({
  terms,
  ledger,
  cancelled = false,
}: {
  terms: Terms;
  ledger: Movement[];
  cancelled?: boolean;
}) {
  const tr = useText();

  const totals = balances(ledger);
  const money = (amount: number) => display(amount, terms.currency, tr.locale);
  return (
    <div className="summary">
      <div>
        <span>{tr("Rental total")}</span>
        <strong>{money(terms.rental)}</strong>
      </div>
      {!cancelled && (
        <div>
          <span>{tr("Advance due")}</span>
          <b>{money(Math.max(0, terms.advance - totals.rental))}</b>
        </div>
      )}
      <div>
        <span>{tr("Rental paid")}</span>
        <b>{money(totals.rental)}</b>
      </div>
      {!cancelled && (
        <div>
          <span>{tr("Rental balance")}</span>
          <strong>{money(terms.rental - totals.rental)}</strong>
        </div>
      )}
      <hr />
      <div>
        <span>{tr("Refundable deposit")}</span>
        <b>{money(terms.deposit)}</b>
      </div>
      {totals.refunded > 0 && (
        <div>
          <span>{tr("Refunded")}</span>
          <b>{money(totals.refunded)}</b>
        </div>
      )}
      {totals.retained > 0 && (
        <div>
          <span>{tr("Retained")}</span>
          <b>{money(totals.retained)}</b>
        </div>
      )}
      <div>
        <span>{tr("Deposit held")}</span>
        <strong>{money(totals.held)}</strong>
      </div>
      {totals.pending > 0 && (
        <div>
          <span>{tr("Under review")}</span>
          <b>{money(totals.pending)}</b>
        </div>
      )}
    </div>
  );
}

const queues = {
  held: "Held deposits",
  settle: "To settle",
  pending: "Owner review",
  collect: "To collect",
  all: "All priced rentals",
};
type Queue = keyof typeof queues;
export function Deposits({
  data,
  open,
  initialCurrency = "",
}: ViewProps & { initialCurrency?: string }) {
  const tr = useText();

  const [queue, setQueue] = useState<Queue>("held");
  const [query, setQuery] = useState("");
  const [order, setOrder] = useState("priority");
  const [currency, chooseCurrency] = useState(initialCurrency);
  const bookings = data.bookings
    .filter(
      (b) => b.terms && !b.service && ["confirmed", "out", "returned", "cancelled"].includes(b.status),
    )
    .map((b) => ({ b, ...depositState(b), vehicle: data.vehicles.find((v) => v.id === b.vehicleId)! }));
  const byCurrency = currencyCodes
    .map((currency) => {
      const rows = bookings.filter((r) => r.b.terms?.currency === currency);
      const sum = (key: Exclude<Queue, "all">) => rows.reduce((total, row) => total + row[key], 0);
      return {
        currency,
        held: sum("held"),
        pending: sum("pending"),
        settle: sum("settle"),
        collect: sum("collect"),
      };
    })
    .filter((c) => c.held || c.collect);
  const items = bookings
    .filter(
      (row) =>
        (!currency || row.b.terms?.currency === currency) &&
        (queue === "all" || row[queue] > 0) &&
        [row.b.title, row.b.phone, row.b.reference, row.vehicle.plate, row.vehicle.model].some((text) =>
          text.toLowerCase().includes(query.trim().toLowerCase()),
        ),
    )
    .sort((a, b) => {
      const key = queue === "all" ? "held" : queue;
      const date = (item: typeof a) =>
        Date.parse(queue === "collect" ? item.b.start : (item.b.returned ?? item.b.end));
      if (order === "value")
        return (
          a.b.terms!.currency.localeCompare(b.b.terms!.currency) || b[key] - a[key] || date(a) - date(b)
        );
      if (order === "date") return date(a) - date(b);
      return (
        Number(b.pending > 0) - Number(a.pending > 0) ||
        Number(b.settle > 0) - Number(a.settle > 0) ||
        date(a) - date(b)
      );
    });
  return (
    <div className="stack">
      {byCurrency.length > 0 && (
        <div className="deposit-totals list">
          {byCurrency.map((summary) => (
            <div className="currency-row" key={summary.currency}>
              {(["held", "settle", "pending", "collect"] as const).map((key) => (
                <button
                  type="button"
                  key={key}
                  onClick={() => {
                    setQuery("");
                    chooseCurrency(summary.currency);
                    setQueue(key);
                  }}
                  aria-pressed={queue === key && (!currency || currency === summary.currency)}
                >
                  <small>{tr(queues[key])}</small>
                  <strong>{display(summary[key], summary.currency, tr.locale)}</strong>
                </button>
              ))}
              {summary.held > 0 && (
                <div className="funds">
                  <div aria-hidden="true" className="funds-bar">
                    <i
                      className="tone-available"
                      style={{ flex: summary.held - summary.pending - summary.settle }}
                    />
                    <i className="tone-service" style={{ flex: summary.pending }} />
                    <i className="tone-reserved" style={{ flex: summary.settle }} />
                  </div>
                  <div className="series">
                    <span className="tone-available">
                      <i />
                      {tr("Open rentals")}{" "}
                      {display(
                        summary.held - summary.pending - summary.settle,
                        summary.currency,
                        tr.locale,
                      )}
                    </span>
                    <span className="tone-service">
                      <i />
                      {tr("Under review")} {display(summary.pending, summary.currency, tr.locale)}
                    </span>
                    <span className="tone-reserved">
                      <i />
                      {tr("Ready to settle")} {display(summary.settle, summary.currency, tr.locale)}
                    </span>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      <small>
        {tr(
          "Held deposits include funds awaiting a decision. To settle shows the remaining amount after return or cancellation, excluding any pending deduction.",
        )}
      </small>
      <div className="deposit-tools">
        <input
          type="search"
          aria-label={tr("Search deposits")}
          maxLength={100}
          placeholder={tr("Customer, booking number or vehicle")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select
          aria-label={tr("Filter by currency")}
          value={currency}
          onChange={(e) => chooseCurrency(e.target.value)}
        >
          <option value="">{tr("All currencies")}</option>
          {currencyCodes.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select
          aria-label={tr("Deposit view")}
          value={queue}
          onChange={(e) => setQueue(e.target.value as Queue)}
        >
          {Object.entries(queues).map(([key, label]) => (
            <option key={key} value={key}>
              {tr(label)}
            </option>
          ))}
        </select>
        <select
          aria-label={tr("Sort deposits")}
          value={order}
          onChange={(e) => setOrder(e.target.value)}
        >
          <option value="priority">{tr("Priority first")}</option>
          <option value="date">
            {queue === "collect" ? tr("Earliest pickup") : tr("Earliest return")}
          </option>
          <option value="value">{tr("Highest by currency")}</option>
        </select>
      </div>
      <WithHistory
        data={data}
        open={open}
        priced
        currency={currency}
        query={query}
        enabled={queue === "all"}
      >
        <h3>
          {tr(queues[queue])} {queue === "all" && data.historyBefore ? "" : "(" + items.length + ")"}
        </h3>
        <div className="list">
          {items.map((row) => {
            const { b, pending, settle, collect, vehicle } = row;
            const key = queue === "all" ? "held" : queue;
            return (
              <button
                key={b.id}
                className="list-row"
                onClick={() => open({ kind: "ledger", booking: b })}
              >
                <span className="list-copy">
                  <strong>{b.title}</strong>
                  <small>
                    #{b.reference} · {tr(statuses[b.status])} · {vehicle.model}
                  </small>
                  <small>
                    <Range booking={b} zone={data.actor.zone} />
                  </small>
                </span>
                <span className="deposit-amount">
                  {display(row[key], b.terms!.currency, tr.locale)}
                  <small>
                    {key !== "held"
                      ? queues[key]
                      : pending
                        ? tr("Review needed")
                        : settle
                          ? tr("To settle")
                          : row.held
                            ? tr("Held")
                            : collect
                              ? tr("To collect")
                              : tr("Nothing held")}
                  </small>
                </span>
                <ChevronRight />
              </button>
            );
          })}
          {!items.length && (
            <div className="empty">
              {queue === "all" && data.historyBefore
                ? tr("No current or recent matches")
                : query
                  ? tr("No matching rentals.")
                  : tr("No rentals in this view.")}
            </div>
          )}
        </div>
      </WithHistory>
    </div>
  );
}

export function Payments({
  b,
  commit,
  busy,
  data,
  open,
  done,
}: ViewProps & ActionProps & { b: Booking }) {
  const tr = useText();

  const terms = b.terms;
  const [kind, setKind] = useState<Movement["kind"]>("collect");
  const [target, setTarget] = useState<Movement>();
  const [form, setForm] = useState(false);
  const [revision, setRevision] = useState(b.revision);
  if ((form || !terms) && revision !== b.revision)
    return (
      <div className="stack">
        <p className="error" role="alert">
          {tr("This booking changed. Review the updated payments before recording an entry.")}
        </p>
        <button
          className="outline"
          onClick={() => {
            setRevision(b.revision);
            setForm(false);
          }}
        >
          {tr("Review payments")}
        </button>
      </div>
    );
  if (!terms)
    return (
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          if (
            await commit("terms", {
              id: b.id,
              revision: b.revision,
              terms: parseTerms(new FormData(e.currentTarget)),
            })
          )
            done(tr("Terms recorded"));
        }}
      >
        <h3>{b.title}</h3>
        <PriceFields currency={data.settings.currency} />
        <button disabled={busy} className="primary">
          {tr("Save terms")}
        </button>
      </form>
    );
  const totals = balances(b.ledger);
  const actions = {
    collect: b.status === "cancelled" ? 0 : terms.deposit - totals.collected,
    rental: b.status === "cancelled" ? 0 : terms.rental - totals.rental,
    refund: totals.available,
    review: totals.available,
    rentalRefund: totals.rental,
  };
  const choices = (Object.keys(actions) as (keyof typeof actions)[]).filter((a) => actions[a] > 0);
  const amount = target?.amount ?? actions[kind as keyof typeof actions];
  function choose(action: Movement["kind"], entry?: Movement) {
    setRevision(b.revision);
    setTarget(entry);
    setKind(action);
    setForm(true);
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = new FormData(e.currentTarget);
    const input = {
      id: b.id,
      revision: b.revision,
      kind,
      note: fields.get("note"),
      ...(target
        ? { target: target.id }
        : { amount: minor(fields.get("amount")), method: fields.get("method") ?? "cash" }),
    };
    if (await commit("money", input)) setForm(false);
  }
  if (form)
    return (
      <form className="stack" onSubmit={submit}>
        <h3>
          {b.title} · #{b.reference}
        </h3>
        {target ? (
          <p>
            {tr(movementNames[kind])} · {tr(movementNames[target.kind])} ·{" "}
            {display(target.amount, terms.currency, tr.locale)}
            <small>{target.note}</small>
          </p>
        ) : (
          <>
            <label>
              {tr("Transaction")}
              <select value={kind} onChange={(e) => setKind(e.target.value as Movement["kind"])}>
                {choices.map((choice) => (
                  <option key={choice} value={choice}>
                    {tr(movementNames[choice])}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {tr("Amount (")}
              {terms.currency})
              <input
                key={kind}
                type="number"
                name="amount"
                step="0.01"
                required
                min="0.01"
                max={amount / 100}
                defaultValue={(amount / 100).toFixed(2)}
              />
            </label>
            {kind !== "review" && (
              <label>
                {tr("Method")}
                <select name="method">
                  <option value="cash">{tr("Cash")}</option>
                  <option value="transfer">{tr("Bank transfer")}</option>
                  <option value="card">{tr("Card")}</option>
                </select>
              </label>
            )}
          </>
        )}
        <label>
          {target || kind === "review" ? tr("Reason") : tr("Receipt reference or note")}
          <input maxLength={240} required={!!target || kind === "review"} name="note" />
        </label>
        {(target || kind === "review") && (
          <small>{tr("The reason appears on the customer’s statement.")}</small>
        )}
        <small>
          {kind === "review"
            ? tr("This amount stays held for the owner’s decision.")
            : tr("Record a manual entry. Payments and refunds happen outside Rove.")}
        </small>
        <button className="primary" disabled={busy}>
          {tr("Save entry")}
        </button>
        <button type="button" className="outline" disabled={busy} onClick={() => setForm(false)}>
          {tr("Back")}
        </button>
      </form>
    );
  return (
    <div className="stack">
      <div className="pair">
        <h3>{b.title}</h3>
        <button className="link" onClick={() => open({ kind: "details", booking: b })}>
          {tr("Booking #")}
          {b.reference}
        </button>
      </div>
      <Summary ledger={b.ledger} terms={terms} cancelled={b.status === "cancelled"} />
      {choices.length > 0 && (
        <button
          className="primary"
          onClick={() => choose(depositState(b).settle > 0 ? "refund" : choices[0])}
        >
          <ReceiptText />
          {tr("Record entry")}
        </button>
      )}
      {b.ledger.length > 0 && <h3>{tr("Payment history")}</h3>}
      {[...b.ledger].reverse().map((entry) => {
        const owner = data.actor.role === "owner" && !b.ledger.some((e) => e.target === entry.id);
        return (
          <div className="entry" key={entry.id}>
            <div className="pair">
              <strong>{tr(movementNames[entry.kind])}</strong>
              {display(entry.amount, terms.currency, tr.locale)}
            </div>
            <small>
              {entryReference(b.reference, b.ledger, entry, tr.locale)} · {entry.staff} ·{" "}
              {localTime(entry.recordedAt, data.actor.zone).setLocale(tr.locale).toFormat("d LLL HH:mm")}{" "}
              {entry.method && tr(entry.method)}
            </small>
            {entry.note && <p>{entry.note}</p>}
            {owner && entry.kind === "review" && (
              <div className="pair">
                <button className="link" onClick={() => choose("approve", entry)}>
                  {tr("Approve retention")}
                </button>
                <button className="link red" onClick={() => choose("decline", entry)}>
                  {tr("Decline")}
                </button>
              </div>
            )}
            {owner && !["review", "decline", "reverse"].includes(entry.kind) && (
              <button className="link" onClick={() => choose("reverse", entry)}>
                {tr("Reverse entry")}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
