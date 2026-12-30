import { categoryKey } from "@/lib/i18n";
import { useText } from "@/components/appearance";
import { VehiclePhotoDetail } from "./vehicle-photo";
import { WithHistory } from "./history";
import { useState, type FormEvent } from "react";
import { Check, Copy, Plus, Search, Wrench, ChevronRight } from "lucide-react";
import { daily, fleetNow, states, tasks, taskTime, type FleetState } from "@/lib/dispatch";
import {
  agencyTime,
  blocks,
  localTime,
  statuses,
  type Booking,
  type Workspace,
  type Vehicle,
} from "@/lib/types";
import { BookingRow, CarName, type Commit, type Panel } from "./common";

export type ViewProps = { data: Workspace; open: (panel: Panel) => void };
export type ActionProps = { commit: Commit; done: (message: string) => void; busy: boolean };

export function Bookings({
  data,
  open,
  items,
  full = false,
  search = true,
}: { items?: Booking[]; search?: boolean; full?: boolean } & ViewProps) {
  const tr = useText();

  const [query, setQuery] = useState("");
  const [status, filter] = useState("");
  const [queue, pick] = useState("");
  const groups = full ? daily(data) : null;
  const filters = groups
    ? [
        { name: "Pickups due", rows: groups.pickups },
        {
          name: "Returns due",
          rows: groups.returns.sort((a, b) => Date.parse(a.end) - Date.parse(b.end)),
        },
        { name: "Offers", rows: groups.offers },
        { name: "Reply needed", rows: groups.waiting },
        { name: "Unassigned", rows: tasks(data).filter((b) => !b.assignedTo) },
      ]
    : [];
  const list = filters.find((g) => g.name === queue)?.rows ?? items ?? data.bookings;
  const bookings = list.filter((b) => {
    const car = data.vehicles.find((v) => v.id === b.vehicleId)!;
    return (
      (!status || status === b.status) &&
      [b.title, b.reference, car.model, car.plate, b.phone].some((value) =>
        value.toLowerCase().includes(query.toLowerCase().trim()),
      )
    );
  });
  return (
    <>
      {full && (
        <div className="quick-choices booking-choices">
          <button
            aria-pressed={!queue}
            onClick={() => {
              pick("");
              filter("");
            }}
          >
            {tr("All bookings")}
          </button>
          {filters.map((g) => (
            <button
              key={g.name}
              aria-pressed={queue === g.name}
              onClick={() => {
                pick(queue === g.name ? "" : g.name);
                filter("");
              }}
            >
              {tr(g.name)} <b>{g.rows.length}</b>
            </button>
          ))}
        </div>
      )}
      {search && (
        <div className="search-bar">
          <label>
            <Search />
            <input
              type="search"
              aria-label={tr("Search bookings")}
              placeholder={tr("Customer, car, plate or reference")}
              maxLength={100}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <select
            value={status}
            aria-label={tr("Booking status")}
            onChange={(e) => {
              filter(e.target.value);
              pick("");
            }}
          >
            <option value="">{tr("All statuses")}</option>
            {Object.entries(statuses).map(([value, title]) => (
              <option key={value} value={value}>
                {tr(title)}
              </option>
            ))}
          </select>
        </div>
      )}
      <WithHistory data={data} open={open} query={query} status={status} enabled={search && !queue}>
        <div className="list">
          {bookings.map((b) => (
            <BookingRow
              key={b.id}
              details={full}
              booking={b}
              zone={data.actor.zone}
              vehicle={data.vehicles.find((v) => v.id === b.vehicleId)!}
              open={() => open({ kind: "details", booking: b })}
            />
          ))}
          {!bookings.length && (
            <p className="empty">
              {data.historyBefore && search && !queue && (query.trim() || status)
                ? tr("No current or recent matches")
                : tr("No matching bookings")}
            </p>
          )}
        </div>
      </WithHistory>
    </>
  );
}

export function Fleet({
  data,
  open,
  initialState = "",
}: ViewProps & { initialState?: FleetState | "" }) {
  const tr = useText();

  const [state, choose] = useState<FleetState | "">(initialState);
  const [query, search] = useState("");
  const [category, setCategory] = useState("");
  const [sort, order] = useState("fleet");
  const { rows, groups } = fleetNow(data);
  const shown = rows.filter(
    ({ car, state: key }) =>
      (!state || state === key) &&
      (!category || category === categoryKey(car.category)) &&
      [car.plate, car.model].some((term) => term.toLowerCase().includes(query.trim().toLowerCase())),
  );
  if (sort === "name") shown.sort((a, b) => a.car.model.localeCompare(b.car.model));
  if (sort === "next")
    shown.sort(
      (a, b) =>
        (a.next ? Date.parse(a.next.start) : Infinity) -
        (b.next ? Date.parse(b.next.start) : Infinity),
    );
  const start = agencyTime(data.actor.zone, data.asOf).startOf("day");
  const dates = Array.from({ length: 7 }, (_, i) => start.plus({ days: i }));
  return (
    <div className="stack">
      <div className="quick-choices" aria-label={tr("Fleet status")}>
        <button aria-pressed={!state} onClick={() => choose("")}>
          {tr("All vehicles")} <b>{rows.length}</b>
        </button>
        {groups.map((g) => (
          <button
            className={"tone-" + g.key}
            aria-pressed={g.key === state}
            key={g.key}
            onClick={() => choose(state === g.key ? "" : g.key)}
          >
            <i />
            {tr(g.label)}
            <b>{g.count}</b>
          </button>
        ))}
      </div>
      <div className="search-bar desk-filters">
        <label>
          <Search />
          <input
            aria-label={tr("Search fleet")}
            type="search"
            placeholder={tr("Search model or plate")}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <select
          aria-label={tr("Filter by vehicle type")}
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option value="">{tr("All categories")}</option>
          {[...new Set(data.vehicles.map((v) => categoryKey(v.category)))].sort().map((c) => (
            <option key={c} value={c}>
              {tr.category(c)}
            </option>
          ))}
        </select>
        <select aria-label={tr("Sort fleet")} value={sort} onChange={(e) => order(e.target.value)}>
          <option value="fleet">{tr("Fleet order")}</option>
          <option value="name">{tr("Model A–Z")}</option>
          <option value="next">{tr("Next start")}</option>
        </select>
      </div>
      <div className="list fleet-list">
        <div className="fleet-grid list-header" aria-hidden="true">
          <span>{tr("Vehicle")}</span>
          <span>{tr("Status now")}</span>
          <span>{tr("Schedule")}</span>
          <div className="week-strip">
            {dates.map((d) => (
              <span key={+d}>
                {d.setLocale(tr.locale).toFormat("ccc")}
                <b>{d.day}</b>
              </span>
            ))}
          </div>
        </div>
        {shown.map(({ car, current, next, activity, state }) => {
          const fmt = (s: string) =>
            localTime(s, data.actor.zone).setLocale(tr.locale).toFormat("d LLL, HH:mm");
          const late = current?.status === "out" && Date.parse(current.end) <= data.asOf;
          const turnaround =
            current && current.status !== "out" && Date.parse(current.end) <= data.asOf;
          const label = turnaround
            ? tr("Turnaround")
            : state === "reserved" && current
              ? statuses[current.status]
              : states[state];
          return (
            <button
              key={car.id}
              className="list-row fleet-grid"
              onClick={() => open({ kind: "car", vehicle: car })}
            >
              <span className="vehicle-key">
                <CarName vehicle={car} />
              </span>
              <span className={"state-tag tone-" + state}>
                <i />
                {tr(label)}
              </span>
              <span className="next-slot">
                {car.needsClearance ? (
                  tr("Inspection and cleaning")
                ) : current ? (
                  <span className={late ? "red" : ""}>
                    {late ? tr("Overdue since ") : state === "out" ? tr("Return ") : tr("Until ")}
                    {fmt(state === "out" ? current.end : current.blockedUntil)}
                  </span>
                ) : next ? (
                  tr("Free until ") + fmt(next.start)
                ) : (
                  tr("No upcoming bookings")
                )}
                <small>
                  {next
                    ? current || car.needsClearance
                      ? tr("Next · ") + fmt(next.start)
                      : tr(statuses[next.status]) + " · " + next.title
                    : tr.category(car.category)}
                </small>
              </span>
              <span className="week-strip">
                {dates.map((d) => {
                  const entries = activity.filter(
                    (b) =>
                      Date.parse(b.start) < +d.plus({ days: 1 }) && Date.parse(b.blockedUntil) > +d,
                  );
                  const label = entries.length
                    ? entries.map((b) => tr(statuses[b.status])).join(", ")
                    : tr("No scheduled block");
                  return (
                    <span
                      key={+d}
                      title={d.setLocale(tr.locale).toFormat("d LLL") + " · " + label}
                      aria-hidden="true"
                      className="week-cell"
                    >
                      {entries.map((b) => (
                        <i className={b.status} key={b.id} />
                      ))}
                    </span>
                  );
                })}
              </span>
              <ChevronRight />
            </button>
          );
        })}
        {!!shown.length && (
          <div className="legend week-key">
            <span>{tr("Scheduled on each day")}</span>
            {(["confirmed", "out", "hold", "maintenance"] as const).map((key) => (
              <span key={key} className={key}>
                <i />
                {tr(statuses[key])}
              </span>
            ))}
          </div>
        )}
        {!shown.length && (
          <div className="empty">
            {!rows.length ? (
              data.actor.role === "owner" ? (
                tr("Add a vehicle to start taking bookings.")
              ) : (
                tr("Your owner can add vehicles in Fleet.")
              )
            ) : (
              <>
                {tr("No vehicles match.")}{" "}
                <button
                  className="link"
                  onClick={() => {
                    search("");
                    setCategory("");
                    choose("");
                  }}
                >
                  {tr("Clear filters")}
                </button>
              </>
            )}
          </div>
        )}
      </div>
      <small className="fleet-help">
        {tr(
          "The seven-day strip marks days with scheduled bookings, holds, service or turnaround. Check exact times in Calendar before quoting.",
        )}
      </small>
    </div>
  );
}

export function VehicleDetail({
  vehicle,
  data,
  open,
  commit,
  done,
  busy,
}: ViewProps & ActionProps & { vehicle: Vehicle }) {
  const tr = useText();

  const items = data.bookings.filter(
    (b) =>
      b.vehicleId === vehicle.id &&
      blocks(b.status) &&
      (b.status === "out" || Date.parse(b.blockedUntil) > data.asOf),
  );
  return (
    <div className="stack">
      <div className="car-line fleet-identity">
        <CarName vehicle={vehicle} showThumb={!vehicle.photoId} />
        <span>{tr.category(vehicle.category)}</span>
      </div>
      <VehiclePhotoDetail vehicle={vehicle} owner={data.actor.role === "owner"} open={open} />
      {vehicle.needsClearance ? (
        <button
          className="primary"
          disabled={busy}
          onClick={async () => {
            if (!(await commit("clearance", { id: vehicle.id, revision: vehicle.returnRevision })))
              return;
            done(tr("Vehicle cleared for pickup"));
          }}
        >
          <Check />
          {tr("Confirm inspection and cleaning complete")}
        </button>
      ) : (
        <button className="primary" onClick={() => open({ kind: "new", vehicleId: vehicle.id })}>
          <Plus />
          {tr("New booking")}
        </button>
      )}
      {data.actor.role === "owner" && (
        <button
          className="outline"
          onClick={() => open({ kind: "new", vehicleId: vehicle.id, service: true })}
        >
          <Wrench />
          {tr("Schedule maintenance")}
        </button>
      )}
      <h3>{tr("Current and upcoming")}</h3>
      <Bookings data={data} open={open} items={items} search={false} />
    </div>
  );
}
function Workload({ data, open }: ViewProps) {
  const tr = useText();

  const [days, range] = useState("7");
  const [filter, show] = useState<string | null | "all">("all");
  const limit =
    days === "all"
      ? Infinity
      : +agencyTime(data.actor.zone, data.asOf)
          .startOf("day")
          .plus({ days: Number(days) });
  const pending = tasks(data).filter((b) => Date.parse(taskTime(b)) < limit);
  const rows = [{ id: null, name: tr("Unassigned") }, ...data.members].map((member) => {
    const jobs = pending.filter((b) => b.assignedTo === member.id);
    const pickups = jobs.filter((b) => b.status === "confirmed").length;
    return { ...member, jobs, pickups, returns: jobs.length - pickups };
  });
  const selection = rows.find((r) => r.id === filter);
  const visible = selection?.jobs ?? pending;
  return (
    <div className="team-board">
      <section className="surface">
        <div className="surface-title">
          <h2>{tr("Handover workload")}</h2>
          <select
            aria-label={tr("Workload period")}
            value={days}
            onChange={(e) => range(e.target.value)}
          >
            <option value="1">{tr("Due today")}</option>
            <option value="7">{tr("Next 7 days")}</option>
            <option value="all">{tr("All scheduled")}</option>
          </select>
        </div>
        <small>
          {tr("Includes earlier work still due. Select a name to see the next handovers.")}
        </small>
        <div className="series">
          <span className="tone-reserved">
            <i />
            {tr("Pickup")}
          </span>
          <span className="tone-available">
            <i />
            {tr("Return")}
          </span>
        </div>
        {rows.map((r) => (
          <button
            className="load-row"
            key={r.id ?? "none"}
            aria-pressed={filter === r.id}
            onClick={() => show(filter === r.id ? "all" : r.id)}
            title={tr("Filter handovers")}
          >
            <span>
              {r.name}
              <small>
                {r.pickups} {tr("pickup")}
                {r.pickups !== 1 ? "s" : ""} · {r.returns} {tr("return")}
                {r.returns !== 1 ? "s" : ""}
              </small>
            </span>
            <span className="meter">
              <i
                className="tone-reserved"
                style={{ width: (100 * r.pickups) / (pending.length || 1) + "%" }}
              />
              <i
                className="tone-available"
                style={{ width: (100 * r.returns) / (pending.length || 1) + "%" }}
              />
            </span>
            <strong>{r.jobs.length}</strong>
          </button>
        ))}
      </section>
      <section className="surface task-list">
        <div className="surface-title">
          <h2>
            {selection?.name ?? tr("All handovers")} ({visible.length})
          </h2>
          {selection && (
            <button className="link" onClick={() => show("all")}>
              {tr("Show all")}
            </button>
          )}
        </div>
        {visible.map((b) => (
          <button
            key={b.id}
            className="assignment-row"
            onClick={() => open({ kind: "details", booking: b })}
          >
            <span className={"badge " + b.status}>
              {b.status === "out" ? tr("Return") : tr("Pickup")}
            </span>
            <span className="list-copy">
              {b.title}
              <small>
                {localTime(taskTime(b), data.actor.zone)
                  .setLocale(tr.locale)
                  .toFormat("ccc d LLL, HH:mm")}{" "}
                · {data.members.find((m) => m.id === b.assignedTo)?.name ?? tr("Unassigned")}
              </small>
            </span>
            <ChevronRight />
          </button>
        ))}
        {!visible.length && <p className="empty">{tr("No handovers in this view.")}</p>}
      </section>
    </div>
  );
}

export function Team({ data, open, commit, busy }: ActionProps & ViewProps) {
  const tr = useText();

  async function remove(action: string, input: object, description: string) {
    if (window.confirm(description)) await commit(action, input);
  }
  return (
    <div className="stack">
      <Workload data={data} open={open} />
      <h2 className="subhead">{tr("Members and invitations")}</h2>
      <div className="list">
        {data.team.map((member) => (
          <div key={member.id} className="list-row">
            <span className="list-copy">
              <strong>{member.name}</strong>
              <small>{member.email ?? tr("Demo account")}</small>
            </span>
            <span>{member.role === "owner" ? tr("Owner") : tr("Employee")}</span>
            {member.role !== "owner" && (
              <button
                className="link red"
                disabled={busy}
                onClick={() =>
                  remove("disable", { id: member.id }, tr("Revoke access for ") + member.name + "?")
                }
              >
                {tr("Revoke access")}
              </button>
            )}
          </div>
        ))}
        {data.invites.map((invite) => (
          <div key={invite.email} className="list-row">
            <span className="list-copy">
              <strong>{invite.email}</strong>
              <small>
                {tr("Invite expires")}{" "}
                {localTime(invite.expires, data.actor.zone)
                  .setLocale(tr.locale)
                  .toFormat("LLL d, HH:mm")}
              </small>
            </span>
            <button
              className="link red"
              disabled={busy}
              onClick={() =>
                remove("revoke-invite", { email: invite.email }, tr("Revoke this invitation?"))
              }
            >
              {tr("Revoke invite")}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Invite({ commit, busy }: ActionProps) {
  const tr = useText();

  const [url, setUrl] = useState("");
  const [copied, setCopied] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const result = await commit("invite", Object.fromEntries(new FormData(e.currentTarget)));
    if (!result) return;
    setUrl(location.origin + "/app#invite=" + result.token);
  }
  if (url)
    return (
      <div className="stack">
        <p>{tr("Share this single-use link with the employee. It expires in 48 hours.")}</p>
        <input
          aria-label={tr("Invitation link")}
          value={url}
          onFocus={(e) => e.target.select()}
          readOnly
        />
        <button
          className="primary"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              setCopied(true);
            } catch {
              window.prompt(tr("Copy invitation link"), url);
            }
          }}
        >
          <Copy />
          {copied ? tr("Copied") : tr("Copy link")}
        </button>
      </div>
    );
  return (
    <form className="stack" onSubmit={submit}>
      <label>
        {tr("Employee email")}
        <input name="email" type="email" maxLength={254} required />
      </label>
      <p>
        {tr(
          "Employees can manage bookings, pickups and returns. A new link replaces any pending invitation for this email.",
        )}
      </p>
      <button className="primary" disabled={busy}>
        {tr("Create invitation link")}
      </button>
    </form>
  );
}
