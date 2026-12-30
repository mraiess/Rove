import { useText } from "@/components/appearance";
import { useId, useState, useRef, useEffect } from "react";
import { ArrowUpRight, ChevronRight, Download, PieChart } from "lucide-react";
import { daily, dayPlan, fleetNow, type FleetState } from "@/lib/dispatch";
import { agencyTime, localTime, type Booking, type Workspace } from "@/lib/types";
import { display } from "@/lib/money";
import { BookingRow } from "./common";
import type { ViewProps } from "./operations";

export function FleetRing({
  data,
  choose,
}: {
  data: Workspace;
  choose: (key: FleetState | "") => void;
}) {
  const tr = useText();

  const { groups } = fleetNow(data);
  const total = data.vehicles.length;
  const segments = groups.filter((g) => g.count);
  const gap = segments.length > 1 ? Math.min(1.4, 40 / total) : 0;
  return (
    <section className="surface fleet-summary">
      <div className="surface-title">
        <h2>{tr("Fleet status")}</h2>
        <button className="text-action" onClick={() => choose("")}>
          {tr("View fleet")} <ArrowUpRight />
        </button>
      </div>
      <div className="ring-body">
        <div className="ring" aria-hidden="true">
          <svg viewBox="0 0 120 120">
            {!total && <circle cx="60" cy="60" r="51" stroke="var(--border)" />}
            {segments.map(({ key, count }, i) => {
              const offset = (segments.slice(0, i).reduce((n, g) => n + g.count, 0) * 100) / total;
              const length = (count * 100) / total - gap;
              return (
                <circle
                  key={key}
                  className={"tone-" + key}
                  cx="60"
                  cy="60"
                  r="51"
                  pathLength="100"
                  strokeDasharray={length + " " + (100 - length)}
                  strokeDashoffset={-offset - gap / 2}
                  transform="rotate(-90 60 60)"
                />
              );
            })}
          </svg>
          <div>
            <strong>{total}</strong>
            {tr("Vehicles")}
          </div>
        </div>
        <div className="ring-legend">
          {groups.map(({ key, count, label }) => (
            <button
              key={key}
              className={"tone-" + key}
              onClick={() => choose(key)}
              title={tr("View matching vehicles")}
            >
              <i />
              {tr(label)}
              <strong>{count}</strong>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Planner({ data, open }: ViewProps) {
  const tr = useText();

  const [days, setDays] = useState(7);
  const [load, setLoad] = useState(false);
  const [hover, setHover] = useState<number>();
  const gradient = useId();
  const now = agencyTime(data.actor.zone, data.asOf).startOf("day");
  const plan = Array.from({ length: days }, (_, index) => dayPlan(data, now.plus({ days: index })));
  const largest = Math.max(
    1,
    ...plan.flatMap((d) => (load ? [data.vehicles.length] : [d.pickups.length, d.returns.length])),
  );
  const scale = Math.ceil(largest / 4) * 4;
  const points = plan.map(({ cars }, i) => [((i + 0.5) * 1000) / days, 200 - (cars * 200) / scale]);
  const line = points.map(([x, y]) => x + "," + y).join(" ");
  const selected = hover === undefined ? undefined : plan[hover];
  const summary = (d: (typeof plan)[number]) =>
    load
      ? d.cars + tr(" of ") + data.vehicles.length + tr(" vehicles")
      : d.pickups.length +
        tr(" pickup") +
        (d.pickups.length === 1 ? "" : "s") +
        " · " +
        d.returns.length +
        tr(" return") +
        (d.returns.length === 1 ? "" : "s");
  return (
    <section className="surface planner">
      <div className="surface-title">
        <h2>{load ? tr("Fleet load") : tr("Handover forecast")}</h2>
        <select
          aria-label={tr("Forecast range")}
          value={days}
          onChange={(e) => setDays(+e.target.value)}
        >
          <option value="7">{tr("Next 7 days")}</option>
          <option value="14">{tr("Next 14 days")}</option>
        </select>
      </div>
      <div className="chart-tools">
        <div className="series">
          {load ? (
            <span className="tone-reserved">
              <i />
              {tr("Cars scheduled")}
            </span>
          ) : (
            <>
              <span className="tone-reserved">
                <i />
                {tr("Pickups")}
              </span>
              <span className="tone-available">
                <i />
                {tr("Returns")}
              </span>
            </>
          )}
        </div>
        <button className="text-action" onClick={() => setLoad(!load)}>
          {load ? tr("Show handovers") : tr("Show fleet load")}
        </button>
      </div>
      <div className={"chart " + (days === 14 ? "two-weeks" : "")}>
        {[4, 3, 2, 1, 0].map((n) => (
          <div className="grid-tick" aria-hidden="true" key={n} style={{ bottom: n * 25 + "%" }}>
            <span>{(scale * n) / 4}</span>
          </div>
        ))}
        {load && (
          <svg className="area" viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="100%">
                <stop stopColor="currentColor" stopOpacity=".27" />
                <stop offset="100%" stopColor="currentColor" stopOpacity=".02" />
              </linearGradient>
            </defs>
            <polygon
              points={points[0][0] + ",200 " + line + " " + points.at(-1)![0] + ",200"}
              fill={"url(#" + gradient + ")"}
            />
            <polyline
              points={line}
              stroke="currentColor"
              fill="none"
              strokeWidth="3"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        )}
        {plan.map((d, i) => {
          const label = d.day.setLocale(tr.locale).toFormat(days === 7 ? "ccc d LLL" : "d LLL, ccc");
          return (
            <button
              key={d.day.toMillis()}
              className={"column" + (i === hover ? " lit" : "")}
              aria-label={label + ", " + summary(d) + tr(", open schedule")}
              onPointerEnter={() => setHover(i)}
              onPointerLeave={() => setHover(undefined)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(undefined)}
              onClick={() =>
                open({ kind: "manifest", date: d.day.toISODate()!, mode: load ? "load" : "all" })
              }
            >
              {load ? (
                <i className="point" style={{ bottom: (d.cars * 100) / scale + "%" }} />
              ) : (
                [d.pickups.length, d.returns.length].map((v, index) => (
                  <i
                    key={index}
                    className={"stick " + (index ? "tone-available" : "tone-reserved")}
                    style={{ height: (v * 100) / scale + "%" }}
                  />
                ))
              )}
              <span className="column-label">
                {d.day.setLocale(tr.locale).toFormat(days === 7 ? "ccc d" : "d")}
              </span>
            </button>
          );
        })}
      </div>
      <div className="chart-note">
        <small>
          {selected ? (
            <>
              <strong>{selected.day.setLocale(tr.locale).toFormat("d LLL")}</strong> ·{" "}
              {summary(selected)}
            </>
          ) : load ? (
            tr("Includes holds, service and turnaround.")
          ) : (
            tr("Select a day to see scheduled pickups and returns.")
          )}
        </small>
        <details>
          <summary>{tr("View data")}</summary>
          <table>
            <caption>
              {tr("Scheduled work in")} {data.actor.zone}
            </caption>
            <thead>
              <tr>
                <th>{tr("Date")}</th>
                <th>{tr("Pickups")}</th>
                <th>{tr("Returns")}</th>
                <th>{tr("Cars")}</th>
              </tr>
            </thead>
            <tbody>
              {plan.map((d) => (
                <tr key={d.day.toMillis()}>
                  <th scope="row">{d.day.setLocale(tr.locale).toFormat("d LLL")}</th>
                  <td>{d.pickups.length}</td>
                  <td>{d.returns.length}</td>
                  <td>{d.cars}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </div>
    </section>
  );
}

export type ManifestMode = "all" | "load" | "pickup" | "return" | "offers";
export function Manifest({
  data,
  open,
  date,
  mode,
}: ViewProps & { date: string; mode: ManifestMode }) {
  const tr = useText();

  const day = localTime(date, data.actor.zone);
  const plan = dayPlan(data, day);
  const due = daily(data);
  const group = (label: string, rows: Booking[]) => (
    <section>
      <h3>
        {tr(label)} ({rows.length})
      </h3>
      <div className="list">
        {rows.map((b) => (
          <BookingRow
            key={b.id}
            booking={b}
            zone={data.actor.zone}
            vehicle={data.vehicles.find((v) => v.id === b.vehicleId)!}
            open={() => open({ kind: "details", booking: b })}
          />
        ))}
        {!rows.length && <p className="empty">{tr("No bookings in this group.")}</p>}
      </div>
    </section>
  );
  return (
    <div className="stack">
      <h3>
        {mode === "offers"
          ? tr("Quotes and holds")
          : day.setLocale(tr.locale).toFormat("cccc d LLLL yyyy")}
      </h3>
      {mode === "load" && (
        <>
          <small>
            {tr(
              "All assignments touching the day, including cleaning time. A car can have more than one assignment.",
            )}
          </small>
          {group(tr("Assignments"), plan.occupied)}
        </>
      )}
      {mode === "all" && (
        <>
          <small>{tr("Includes scheduled returns for bookings awaiting pickup.")}</small>
          {group(tr("Pickups"), plan.pickups)}
          {group(tr("Returns"), plan.returns)}
        </>
      )}
      {mode === "pickup" && group(tr("Pickups due, including earlier dates"), due.pickups)}
      {mode === "return" &&
        group(
          tr("Returns due, including overdue"),
          due.returns.sort((a, b) => Date.parse(a.end) - Date.parse(b.end)),
        )}
      {mode === "offers" && group(tr("Expiring first"), due.offers)}
      {mode !== "offers" && data.vehicles.length > 0 && (
        <button className="outline" onClick={() => open({ kind: "new", date })}>
          {tr("Book on")} {day.setLocale(tr.locale).toFormat("d LLL")}
          <ChevronRight />
        </button>
      )}
    </div>
  );
}

const amounts = ["paid", "refunded", "collected", "released", "retained"] as const;
const columns = [
  "Rental paid",
  "Rental refunded",
  "Deposits received",
  "Deposits refunded",
  "Retained",
];
export function Register({ data, currency }: { data: Workspace; currency: string }) {
  const tr = useText();

  const [days, setDays] = useState(7);
  const [selected, setSelected] = useState<string>();
  const today = agencyTime(data.actor.zone, data.asOf).startOf("day");
  const series = Array.from({ length: days }, (_, i) => {
    const day = today.minus({ days: days - i - 1 });
    const date = day.toISODate()!;
    return {
      day,
      date,
      paid: 0,
      refunded: 0,
      collected: 0,
      released: 0,
      retained: 0,
      ...data.register?.find((r) => r.date === date && r.currency === currency),
    };
  });
  const active = series.find((r) => r.date === selected) ?? series.at(-1)!;
  const chart = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const view = chart.current;
    const bar = view?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (view && bar && view.scrollWidth > view.clientWidth) {
      const delta = bar.getBoundingClientRect().left - view.getBoundingClientRect().left;
      if (delta < 0 || delta + bar.offsetWidth > view.clientWidth)
        view.scrollLeft += delta - (view.clientWidth - bar.offsetWidth) / 2;
    }
  }, [active.date, days, currency]);
  const sum = (k: (typeof amounts)[number]) => series.reduce((n, r) => n + r[k], 0);
  const [stream, setStream] = useState<string>();
  const deposits =
    (stream ??
      (!sum("paid") && !sum("refunded") && (sum("collected") || sum("released"))
        ? "deposits"
        : "rentals")) === "deposits";
  const received = deposits ? "collected" : "paid";
  const refunded = deposits ? "released" : "refunded";
  const high = Math.max(...series.flatMap((r) => [r[received], r[refunded]]));

  function download() {
    const lines = series.map((row) =>
      [row.date, currency, ...amounts.map((k) => (row[k] / 100).toFixed(2))].join(","),
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([[tr("Date,Currency,") + columns.map(tr).join(","), ...lines].join("\r\n")], {
        type: "text/csv",
      }),
    );
    a.download =
      "rove-register-" + currency + "-" + series[0].date + "-" + series.at(-1)!.date + ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  return (
    <section className="surface cash-register">
      <div className="surface-title">
        <h2>{tr("Daily register")}</h2>
        <div className="small-tools">
          <select
            aria-label={tr("Register activity")}
            value={deposits ? tr("deposit") + (tr.locale === "en" ? "s" : "") : "rentals"}
            onChange={(e) => setStream(e.target.value)}
          >
            <option value="rentals">{tr("Rental payments")}</option>
            <option value="deposits">{tr("Deposit activity")}</option>
          </select>
          <select
            value={days}
            aria-label={tr("Register range")}
            onChange={(e) => {
              setDays(+e.target.value);
              setSelected(undefined);
            }}
          >
            <option value={7}>{tr("Last 7 days")}</option>
            <option value={30}>{tr("Last 30 days")}</option>
          </select>
          <button className="outline" onClick={download}>
            <Download /> CSV
          </button>
        </div>
      </div>
      <div className="register-main">
        <div>
          <small>{deposits ? tr("Deposits received less refunds") : tr("Net rental receipts")}</small>
          <strong>{display(sum(received) - sum(refunded), currency, tr.locale)}</strong>
          <div className="series">
            <span className="tone-reserved">
              <i />
              {tr("Received")} {display(sum(received), currency, tr.locale)}
            </span>
            <span className="tone-refund">
              <i />
              {tr("Refunded")} {display(sum(refunded), currency, tr.locale)}
            </span>
          </div>
        </div>
        <div>
          {!high ? (
            <p className="blank-plot">
              {tr("No")}{" "}
              {deposits ? tr("deposit") + (tr.locale === "en" ? "s" : "") : tr("rental payments")}{" "}
              {tr("or refunds in this period.")}
            </p>
          ) : (
            <div className="cash-chart" ref={chart}>
              {series.map((r) => (
                <button
                  key={r.date}
                  aria-pressed={active === r}
                  onClick={() => setSelected(r.date)}
                  onFocus={() => setSelected(r.date)}
                  aria-label={
                    r.day.setLocale(tr.locale).toFormat("d LLL") +
                    tr(", received ") +
                    display(r[received], currency, tr.locale) +
                    tr(", refunded ") +
                    display(r[refunded], currency, tr.locale)
                  }
                >
                  <i
                    className="stick tone-reserved"
                    style={{ height: (r[received] * 100) / high + "%" }}
                  />
                  <i
                    className="stick tone-refund"
                    style={{ height: (r[refunded] * 100) / high + "%" }}
                  />
                </button>
              ))}
            </div>
          )}
          <div className="pair period-range">
            <small>
              {series[0].day.setLocale(tr.locale).toFormat("d LLL")} {tr("– today")}
            </small>
            <small>{active.day.setLocale(tr.locale).toFormat("ccc d LLL")}</small>
          </div>
        </div>
      </div>
      <div className="register-row">
        <label>
          {tr("Day")}
          <select
            aria-label={tr("Register day")}
            value={active.date}
            onChange={(e) => setSelected(e.target.value)}
          >
            {[...series].reverse().map((r) => (
              <option key={r.date} value={r.date}>
                {r.day.setLocale(tr.locale).toFormat("d LLL")}
              </option>
            ))}
          </select>
        </label>
        {amounts.map((k, i) => (
          <div key={k}>
            <small>{tr(columns[i])}</small>
            <strong>{display(active[k], currency, tr.locale)}</strong>
          </div>
        ))}
      </div>
      <small>
        {tr("Posted amounts in")} {currency}
        {tr(", after corrections. Opening balances are excluded.")}{" "}
        {deposits && tr("Retentions are shown separately.")}
      </small>
    </section>
  );
}

export function EmptyOverview({ open }: Pick<ViewProps, "open">) {
  const tr = useText();

  return (
    <section className="surface start-fleet">
      <PieChart />
      <div>
        <h2>{tr("Build your fleet")}</h2>
        <p>{tr("Add your first car or import a fleet list to start checking availability.")}</p>
      </div>
      <button className="primary" onClick={() => open({ kind: "addCar" })}>
        {tr("Add vehicle")}
      </button>
    </section>
  );
}
