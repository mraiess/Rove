import { useText } from "@/components/appearance";
import { useState } from "react";
import {
  Camera,
  Globe,
  Settings2,
  Activity,
  AlertCircle,
  ArrowDownToLine,
  ChevronRight,
  CalendarClock,
  CarFront,
  Check,
  MessagesSquare,
  Wallet,
  ArrowUpRight,
  ArrowDownLeft,
  Clock3,
  CheckCircle2,
} from "lucide-react";
import type { ActionProps, ViewProps } from "./operations";
import { Range, Thumb } from "./common";
import { localTime, type Workspace, type Review } from "@/lib/types";
import { currencyCodes, depositState, display } from "@/lib/money";
import { daily, fleetNow, tasks, taskTime, type FleetState } from "@/lib/dispatch";
import { EmptyOverview, FleetRing, Planner, Register } from "./charts";

export function Overview({
  data,
  open,
  draftCount,
  fleet,
  deposits,
}: ViewProps & {
  draftCount: number;
  fleet: (key: FleetState | "") => void;
  deposits: (currency: string) => void;
}) {
  const tr = useText();

  const {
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
  } = daily(data);
  const actionCount = attention + draftCount;
  const [mine, showMine] = useState(false);
  const [later, setLater] = useState(false);
  const [chosen, select] = useState("");
  const currencies = currencyCodes.filter(
    (c) =>
      c === data.settings.currency ||
      data.bookings.some((b) => b.terms?.currency === c) ||
      data.register?.some((r) => r.currency === c),
  );
  const currency = currencies.find((c) => c === chosen) ?? data.settings.currency;
  const visible = tasks(data).filter((b) => {
    const time = Date.parse(taskTime(b));
    return (
      (!mine || b.assignedTo === data.actor.id) &&
      (later ? time >= +tomorrow && time < +tomorrow.plus({ days: 1 }) : time < +tomorrow)
    );
  });
  const free = fleetNow(data).groups[0].count;
  const held = data.bookings
    .filter((b) => b.terms?.currency === currency)
    .reduce((n, b) => n + depositState(b).held, 0);
  const today = now.toISODate()!;
  const owner = data.actor.role === "owner";
  return (
    <div className="overview">
      <div className="metrics">
        <button className="metric tone-available" onClick={() => fleet("available")}>
          <span>
            <i>
              <CarFront />
            </i>{" "}
            {tr("Available now")}
            <ChevronRight />
          </span>
          <strong>
            {free}{" "}
            <small>
              {tr("of")} {data.vehicles.length} {tr("cars")}
            </small>
          </strong>
        </button>
        <button
          className="metric tone-reserved"
          onClick={() => open({ kind: "manifest", mode: "pickup", date: today })}
        >
          <span>
            <i>
              <ArrowUpRight />
            </i>{" "}
            {tr("Pickups due")}
            <ChevronRight />
          </span>
          <strong>
            {pickups.length}{" "}
            <small>
              {pickups.some((b) => +new Date(b.start) < +now.startOf("day"))
                ? tr("incl. earlier")
                : tr("today")}
            </small>
          </strong>
        </button>
        <button
          className="metric tone-return"
          onClick={() => open({ kind: "manifest", mode: "return", date: today })}
        >
          <span>
            <i>
              <ArrowDownLeft />
            </i>{" "}
            {tr("Returns due")}
            <ChevronRight />
          </span>
          <strong>
            {returns.length}{" "}
            <small className={late.length ? "red" : ""}>
              {late.length ? late.length + tr(" overdue") : tr("today")}
            </small>
          </strong>
        </button>
        <button className="metric tone-money" onClick={() => deposits(currency)}>
          <span>
            <i>
              <Wallet />
            </i>{" "}
            {tr("Deposits held")}
            <ChevronRight />
          </span>
          <strong className="held-value">{display(held, currency, tr.locale)}</strong>
        </button>
      </div>
      {currencies.length > 1 && (
        <label className="currency-switch">
          {tr("Display amounts in")}
          <select value={currency} onChange={(e) => select(e.target.value)}>
            {currencies.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      )}
      {!data.vehicles.length && owner && <EmptyOverview open={open} />}
      <div className="dash-grid">
        <Planner data={data} open={open} />
        <FleetRing data={data} choose={fleet} />
        <section className="surface agenda-card">
          <div className="surface-title">
            <h2>{tr("Handovers")}</h2>
            <div className="segmented">
              {["Today", "Tomorrow"].map((s, i) => (
                <button key={s} aria-pressed={later === !!i} onClick={() => setLater(!!i)}>
                  {tr(s)}
                </button>
              ))}
            </div>
          </div>
          {data.members.length > 1 && (
            <div className="pair handover-filter">
              <strong>
                {mine ? tr("My handovers") : tr("All handovers")} ({visible.length})
              </strong>
              <button className="link" onClick={() => showMine(!mine)}>
                {mine ? tr("Show team") : tr("Assigned to me")}
              </button>
            </div>
          )}
          {visible.map((b) => {
            const car = data.vehicles.find((v) => v.id === b.vehicleId)!;
            const when = localTime(taskTime(b), data.actor.zone);
            const pickup = b.status === "confirmed";
            const overdue = !pickup && +when <= data.asOf;
            return (
              <button
                key={b.id}
                className="list-row"
                onClick={() => open({ kind: "details", booking: b })}
              >
                <span className={"event-time" + (overdue ? " red" : "")}>
                  {when.setLocale(tr.locale).toFormat("HH:mm")}
                  <small>{when.setLocale(tr.locale).toFormat("d LLL")}</small>
                </span>
                <Thumb vehicle={car} />
                <span className="list-copy">
                  <strong>{b.title}</strong>
                  <small>
                    {car.model} · {car.plate}
                  </small>
                  {(b.assignedTo || data.members.length > 1) && (
                    <small>
                      {data.members.find((m) => m.id === b.assignedTo)?.name ?? tr("Unassigned")}
                    </small>
                  )}
                </span>
                <span className={"badge " + (overdue ? "urgent" : b.status)}>
                  {pickup ? tr("Pickup") : overdue ? tr("Overdue") : tr("Return")}
                </span>
                <ChevronRight />
              </button>
            );
          })}
          {!visible.length && (
            <p className="empty">
              {mine
                ? tr("Nothing assigned to you for this day.")
                : tr("No outstanding handovers for this day.")}
            </p>
          )}
        </section>
        <section className="surface attention-card" id="attention">
          <div className="surface-title">
            <h2>{tr("Needs attention")}</h2>
            <span className={"total-count" + (actionCount ? " urgent" : "")}>{actionCount}</span>
          </div>
          {draftCount > 0 && (
            <button className="list-row" onClick={() => open({ kind: "drafts" })}>
              <Camera />
              <span>
                {tr("Inspection drafts (")}
                {draftCount})<small>{tr("Resume on this device")}</small>
              </span>
            </button>
          )}
          {affected.map((b) => (
            <button
              key={"risk" + b.id}
              className="list-row"
              onClick={() => open({ kind: "details", booking: b })}
            >
              <AlertCircle className="red" />
              <span>
                {tr("Pickup at risk ·")} {b.title}
                <small>
                  <Range booking={b} zone={data.actor.zone} /> {tr("· Review assignment")}
                </small>
              </span>
            </button>
          ))}
          {late.map((b) => (
            <button
              key={"late" + b.id}
              className="list-row"
              onClick={() => open({ kind: "details", booking: b })}
            >
              <CalendarClock className="red" />
              <span>
                {b.title}
                <small>
                  {tr("Overdue since")}{" "}
                  {localTime(b.end, data.actor.zone).setLocale(tr.locale).toFormat("d LLL HH:mm")}
                </small>
              </span>
            </button>
          ))}
          {blocked.map((v) => (
            <button key={v.id} className="list-row" onClick={() => open({ kind: "car", vehicle: v })}>
              <CarFront />
              <span>
                {tr("Clearance ·")} {v.model}
                <small>{v.plate}</small>
              </span>
            </button>
          ))}
          {waiting.map((b) => (
            <button
              key={"reply" + b.id}
              className="list-row"
              onClick={() => open({ kind: "share", booking: b })}
            >
              <MessagesSquare />
              <span>
                {b.title}
                <small>{tr("Customer request · Reply needed")}</small>
              </span>
            </button>
          ))}
          {review.map(({ b, pending, settle }) => (
            <button
              key={"review" + b.id}
              className="list-row"
              onClick={() => open({ kind: "ledger", booking: b })}
            >
              <Wallet />
              <span>
                {b.title}
                <small>
                  {pending > 0
                    ? display(pending, b.terms!.currency, tr.locale) + tr(" · Awaiting owner review")
                    : display(settle, b.terms!.currency, tr.locale) + tr(" · Deposit to settle")}
                </small>
              </span>
            </button>
          ))}
          {!actionCount && (
            <div className="clear-state">
              <CheckCircle2 />
              <strong>{tr("All caught up")}</strong>
            </div>
          )}
          {offers.length > 0 && (
            <button
              className="list-row offer-watch"
              onClick={() => open({ kind: "manifest", mode: "offers", date: today })}
            >
              <Clock3 />
              <span>
                {tr("Open offers (")}
                {offers.length})
                <small>
                  {tr("Next expiry")}{" "}
                  {localTime(offers[0].expires!, data.actor.zone)
                    .setLocale(tr.locale)
                    .toFormat("d LLL, HH:mm")}
                </small>
              </span>
              <ChevronRight />
            </button>
          )}
        </section>
      </div>
      {owner && (
        <>
          <Register data={data} currency={currency} />
          <div className="surface agency-tools">
            <a className="desk-site-link" href="/app/vitrine">
              <Globe />
              {tr("Agency website")}
            </a>
            <button onClick={() => open({ kind: "settings" })}>
              <Settings2 />
              {tr("Agency settings")}
            </button>
            <button onClick={() => open({ kind: "transfer" })}>
              <ArrowDownToLine />
              {tr("Import and export")}
            </button>
            <button onClick={() => open({ kind: "activity" })}>
              <Activity />
              {tr("Agency activity")}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

const activityNames: Record<string, string> = {
  site: "Agency website",
  settings: "Updated agency settings",
  register: "Created agency",
  recover: "Recovered account",
  "change-password": "Changed password",
  "new-code": "Issued recovery code",
  "revoke-code": "Revoked recovery code",
  "sign-out-others": "Signed out other devices",
  join: "Joined team",
  vehicles: "Added vehicle",
  "vehicle-photo": "Updated vehicle photo",
  "catalogue-copy": "Copied fleet photo to catalogue",
  bookings: "Created booking",
  reschedule: "Revised booking",
  transition: "Booking update",
  clearance: "Cleared vehicle",
  money: "Posted ledger entry",
  invite: "Issued invite",
  disable: "Removed staff access",
  "revoke-invite": "Revoked invite",
  terms: "Set pricing",
  assign: "Handover assignment",
  decide: "Reviewed time change",
  reply: "Replied to request",
  extend: "Extended rental",
  import: "Imported data",
  export: "Exported data",
  share: "Created trip link",
  unshare: "Revoked trip link",
};

export function ActivityFeed({ data }: { data: Workspace }) {
  const tr = useText();

  const [term, search] = useState("");
  const [person, select] = useState("");
  const entries = data.activity.filter(
    (a) =>
      (!person || person === a.staff) &&
      [
        tr(activityNames[a.action] ?? a.action),
        a.event && tr(a.event),
        a.staff,
        a.reference ? "#" + a.reference : "",
      ].some((value) => value?.toLowerCase().includes(term.trim().toLowerCase())),
  );
  return (
    <div className="stack">
      <small>
        {tr("Latest 50 staff actions ·")} {data.actor.zone}
      </small>
      <input
        type="search"
        aria-label={tr("Search actions")}
        placeholder={tr("Action, name or booking number")}
        value={term}
        onChange={(e) => search(e.target.value)}
      />
      <select aria-label={tr("Staff name")} value={person} onChange={(e) => select(e.target.value)}>
        <option value="">{tr("All staff")}</option>
        {[...new Set(data.activity.map((a) => a.staff))].sort().map((name) => (
          <option key={name}>{name}</option>
        ))}
      </select>
      <small role="status">
        {entries.length} {tr("of")} {data.activity.length} actions
      </small>
      {entries.map((a, index) => (
        <div key={index} className="entry">
          <strong>
            {tr(activityNames[a.action] ?? a.action)}
            {a.event && " · " + tr(a.event)}
            {a.reference && " · #" + a.reference}
          </strong>
          <small>
            {a.staff} ·{" "}
            {localTime(a.time, data.actor.zone).setLocale(tr.locale).toFormat("d LLL yyyy HH:mm")}
          </small>
        </div>
      ))}
    </div>
  );
}

function download(text: string, type: string, filename: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}

export function AgencySettings({ data, commit, done, busy }: ViewProps & ActionProps) {
  const tr = useText();

  const [current] = useState(data.settings);
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const input = {
          guided: form.has("guided"),
          version: current.version,
          currency: form.get("currency"),
          turnaround: Number(form.get("turnaround")),
          instructions: form.get("instructions"),
        };
        if (await commit("settings", input)) done(tr("Agency settings saved"));
      }}
    >
      <div>
        <h3>{data.actor.company}</h3>
        <small>{data.actor.zone}</small>
      </div>
      <label>
        {tr("Default currency")}
        <select name="currency" defaultValue={current.currency}>
          {currencyCodes.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <label>
        {tr("Turnaround time (minutes)")}
        <input
          name="turnaround"
          type="number"
          min={0}
          max={1440}
          step={1}
          required
          defaultValue={current.turnaround}
        />
      </label>
      <small>
        {tr(
          "Reserve up to 24 hours for inspection and cleaning after each scheduled return. The team still needs to clear returned vehicles in Fleet.",
        )}
      </small>
      <label className="toggle">
        <input type="checkbox" name="guided" defaultChecked={current.guided} />
        {tr("Require guided inspections")}
      </label>
      <small>
        {tr(
          "Applies immediately at pickup and return. Staff must record mileage, fuel and four exterior angles. Only the owner can explain a missing photo.",
        )}
      </small>
      <label>
        {tr("Pickup instructions")}
        <textarea
          name="instructions"
          rows={4}
          maxLength={500}
          defaultValue={current.instructions}
          placeholder={tr("Where to meet, what to bring and how to reach the desk")}
        />
      </label>
      <small>
        {tr(
          "New reservations and imports use these defaults. Staff can customize the instructions your customers see on their private trip page. Existing bookings stay unchanged.",
        )}
      </small>
      <button className="primary" disabled={busy}>
        <Check />
        {tr("Save settings")}
      </button>
    </form>
  );
}

export function Transfers({ commit, done, busy, data }: ActionProps & ViewProps) {
  const tr = useText();

  const [version, setVersion] = useState(0);
  const [text, setText] = useState("");
  const [review, setReview] = useState<Review>();
  const [error, setError] = useState("");
  return (
    <div className="stack">
      <h3>{tr("Bring in upcoming bookings")}</h3>
      <p>
        {tr(
          "Use one CSV row per booking. For a vehicle only, fill the first three columns. Include seconds and the UTC offset on future dates.",
        )}
      </p>
      <a className="link" href="/import-template.csv" download>
        {tr("Download CSV template")}
      </a>
      <label>
        {tr("CSV file")}
        <input
          disabled={busy}
          type="file"
          accept=".csv,text/csv"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            setReview(undefined);
            setError("");
            setText("");
            if (!file) return;
            if (file.size > 200000) return setError(tr("Choose a CSV under 200 KB."));
            try {
              setText(await file.text());
            } catch {
              setError(tr("Unable to open this file."));
            }
          }}
        />
      </label>
      {error && (
        <p role="alert" className="error">
          {tr(error)}
        </p>
      )}
      <button
        disabled={!text || busy}
        className="outline"
        onClick={async () => {
          setVersion(data.settings.version);
          const result = await commit("import-preview", {
            csv: text,
            settingsVersion: data.settings.version,
          });
          setReview(result?.review);
        }}
      >
        {tr("Preview import")}
      </button>
      {review && (
        <>
          {version !== data.settings.version ? (
            <p className="error">{tr("Agency settings changed. Preview again.")}</p>
          ) : (
            <small>
              {tr("Includes")} {data.settings.turnaround}{" "}
              {tr("minutes of turnaround after each rental and the agency’s pickup instructions.")}
            </small>
          )}
          {review.errors.map((message, i) => (
            <p className="error" key={i}>
              {tr(message)}
            </p>
          ))}
          <div className="import-table">
            {review.rows.map((row, i) => (
              <div className="entry" key={i}>
                <b>
                  {row.model} · {row.plate}
                </b>
                {row.title ? (
                  <>
                    <span>
                      {row.title} · {display(row.rental, row.currency, tr.locale)}
                    </span>
                    <small>
                      {row.start} – {row.end}
                    </small>
                    <strong>
                      {tr("Held ·")} {display(row.held, row.currency, tr.locale)} {tr("of")}{" "}
                      {display(row.deposit, row.currency, tr.locale)}
                    </strong>
                  </>
                ) : (
                  <small>{tr("Fleet only")}</small>
                )}
              </div>
            ))}
          </div>
          {version === data.settings.version && !review.errors.length && (
            <button
              className="primary"
              disabled={busy}
              onClick={async () => {
                if (await commit("import", { csv: text, settingsVersion: version }))
                  done(tr("Import complete"));
              }}
            >
              <Check />
              {tr.locale === "fr"
                ? tr("Confirm rows") + " (" + review.rows.length + ")"
                : "Confirm " +
                  review.rows.length +
                  " reviewed " +
                  (review.rows.length === 1 ? "row" : "rows")}
            </button>
          )}
        </>
      )}
      <div className="entry">
        <h3>{tr("Download agency records")}</h3>
        <small>
          {tr(
            "JSON with vehicles, bookings, agreement history, financial entries, inspection metadata, requests and recent activity. Original photo files are stored separately.",
          )}
        </small>
        <button
          className="outline"
          disabled={busy}
          onClick={async () => {
            const result = await commit("export", {});
            if (result?.archive)
              download(
                JSON.stringify(result.archive, null, 2),
                "application/json",
                "rove-agency.json",
              );
          }}
        >
          {tr("Export JSON")}
        </button>
      </div>
    </div>
  );
}
