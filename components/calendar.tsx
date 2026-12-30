import { categoryKey } from "@/lib/i18n";
import { useEffect } from "react";

import { useText } from "@/components/appearance";
import { eligibleCars, validPeriod } from "@/lib/dispatch";
import { useState, useRef } from "react";
import {
  ArrowRight,
  CalendarDays,
  CarFront,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Search,
  SlidersHorizontal,
  Wrench,
  X,
  Plus,
} from "lucide-react";
import { DateTime } from "luxon";
import {
  agencyTime,
  fieldTime,
  blocks,
  localTime,
  statuses,
  type Booking,
  type Vehicle,
  type Workspace,
  type Status,
} from "@/lib/types";
import { CarName, type Panel } from "./common";

const categories: Status[] = ["confirmed", "out", "hold", "maintenance"];
type CalendarProps = {
  data: Workspace;
  open: (panel: Panel) => void;
  start: DateTime;
  duration: number;
  setDuration: (duration: number) => void;
  setStart: (date: DateTime) => void;
};

function dayHours(booking: Booking, day: DateTime, tr: ReturnType<typeof useText>) {
  const start = localTime(booking.start, day.zoneName!);
  const end = localTime(booking.end, day.zoneName!);
  if (+end <= +day)
    return tr("Turnaround until ") + localTime(booking.blockedUntil, day.zoneName!).toFormat("HH:mm");
  const continues = +end >= +day.plus({ days: 1 });
  if (+start <= +day) return continues ? tr("All day") : tr("Until ") + end.toFormat("HH:mm");
  if (continues) return tr("From ") + start.toFormat("HH:mm");
  return start.toFormat("HH:mm") + " – " + end.toFormat("HH:mm");
}

function offset(time: DateTime, start: DateTime) {
  return time.startOf("day").diff(start, "days").days + (time.hour * 60 + time.minute) / 1440;
}

function Bar({
  booking,
  start,
  days,
  open,
}: {
  booking: Booking;
  start: DateTime;
  days: number;
  open: () => void;
}) {
  const tr = useText();

  const from = localTime(booking.start, start.zoneName!);
  const until = localTime(booking.end, start.zoneName!);
  const left = Math.max(0, offset(from, start));
  const blocked = localTime(booking.blockedUntil, start.zoneName!);
  const right = Math.min(days, offset(blocked, start));
  const reserved = Math.min(right, Math.max(left, offset(until, start)));
  if (left >= right) return null;
  const service = booking.status === "maintenance";
  const label = [
    tr(statuses[booking.status]),
    from.setLocale(tr.locale).toFormat("d MMM HH:mm"),
    until.setLocale(tr.locale).toFormat("d MMM HH:mm"),
    ...(booking.turnaround
      ? [tr("Turnaround until ") + blocked.setLocale(tr.locale).toFormat("d MMM HH:mm")]
      : []),
  ].join(", ");
  return (
    <button
      className={"bar " + booking.status}
      style={{
        left: (left / days) * 100 + "%",
        width: ((right - left) / days) * 100 + "%",
      }}
      onClick={open}
      title={booking.title + ", " + label}
    >
      <span className="block" style={{ width: ((reserved - left) / (right - left)) * 100 + "%" }}>
        <strong>
          {service && <Wrench size={14} />}
          {booking.title}
        </strong>
        <span className="bar-time" aria-hidden>
          <Clock3 size={13} />
          {from.setLocale(tr.locale).toFormat("HH:mm")}
          <ArrowRight size={13} />
          {until.setLocale(tr.locale).toFormat("HH:mm")}
        </span>
      </span>
      <span className="visually-hidden">{label}</span>
      {reserved < right && (
        <span
          aria-hidden
          className="turnaround"
          style={{ width: ((right - reserved) / (right - left)) * 100 + "%" }}
        />
      )}
    </button>
  );
}

export function Calendar({ data, open, start, setStart, duration, setDuration }: CalendarProps) {
  const tr = useText();

  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const searchInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (searching) searchInput.current?.focus();
  }, [searching]);
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [finding, find] = useState(false);
  const [filters, setFilters] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const now = agencyTime(data.actor.zone, data.asOf);
  const today = now.startOf("day");
  const dates = Array.from({ length: duration }, (_, i) => start.plus({ days: i }));
  const end = start.plus({ days: duration });
  const visible = data.bookings.filter(
    (b) => blocks(b.status) && Date.parse(b.start) < +end && Date.parse(b.blockedUntil) > +start,
  );
  function matches(car: Vehicle) {
    const bookings = visible.filter((b) => b.vehicleId === car.id);
    return (
      (!category || categoryKey(car.category) === category) &&
      (!status || bookings.some((b) => b.status === status)) &&
      [car.model, car.plate, ...bookings.map((b) => b.title)].some((s) =>
        s.toLowerCase().includes(query.toLowerCase().trim()),
      )
    );
  }
  const cars = data.vehicles.filter(matches);
  const marker = offset(now, start);
  const strip = Array.from({ length: 7 }, (_, i) => start.startOf("week").plus({ days: i }));
  const jump = (days: number) => setStart(start.plus({ days }));
  const filtered = !!(status || category);
  const offsetDays = duration === 7 ? 2 : 0;
  const focusDay = dates[offsetDays];
  return (
    <>
      <div className="toolbar">
        <div className="date-nav">
          <div className="arrows">
            <button aria-label={tr("Previous dates")} onClick={() => jump(-duration)}>
              <ChevronLeft />
            </button>
            <button aria-label={tr("Next dates")} onClick={() => jump(duration)}>
              <ChevronRight />
            </button>
          </div>
          <div className="date-picker">
            <button className="month" onClick={() => picker.current?.showPicker()}>
              {focusDay.setLocale(tr.locale).toFormat("LLLL yyyy")} <ChevronDown />
            </button>
            <input
              type="date"
              aria-label={tr("Go to date")}
              tabIndex={-1}
              ref={picker}
              value={focusDay.toISODate()!}
              onChange={(e) => {
                if (e.target.value)
                  setStart(localTime(e.target.value, data.actor.zone).minus({ days: offsetDays }));
              }}
            />
          </div>
          <button
            className="outline today"
            onClick={() => setStart(today.minus({ days: duration === 7 ? 2 : 0 }))}
          >
            {tr("Today")}
          </button>
        </div>
        <div className="tools">
          <button
            className={"outline find-car " + (finding ? "active" : "")}
            aria-expanded={finding}
            onClick={() => find(!finding)}
          >
            <CarFront />
            {tr("Find a car")}
          </button>
          <button
            className={"outline " + (filtered ? "active" : "")}
            onClick={() => setFilters(!filters)}
            aria-expanded={filters}
          >
            <SlidersHorizontal />
            {tr("Filters")}
            {filtered && " •"}
          </button>
          <label className="outline view">
            <CalendarDays />
            {duration === 7 ? tr("Week") : duration === 3 ? tr("3 days") : tr("Day")}
            <ChevronDown />
            <select
              aria-label={tr("Calendar view")}
              value={duration}
              onChange={(e) => {
                const count = Number(e.target.value);
                setDuration(count);
                setStart(focusDay.minus({ days: count === 7 ? 2 : 0 }));
              }}
            >
              <option value={7}>{tr("Week")}</option>
              <option value={3}>{tr("3 days")}</option>
              <option value={1}>{tr("Day")}</option>
            </select>
          </label>
        </div>
      </div>
      {filters && (
        <div className="filters">
          <select
            aria-label={tr("Vehicle category")}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">{tr("All categories")}</option>
            {[...new Set(data.vehicles.map((v) => categoryKey(v.category)))].map((c) => (
              <option key={c} value={c}>
                {tr.category(c)}
              </option>
            ))}
          </select>
          <select
            aria-label={tr("Booking status")}
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">{tr("All statuses")}</option>
            {categories.map((s) => (
              <option value={s} key={s}>
                {tr(statuses[s])}
              </option>
            ))}
          </select>
          <button
            className="link"
            onClick={() => {
              setStatus("");
              setCategory("");
            }}
          >
            {tr("Reset")}
          </button>
        </div>
      )}
      {finding && <Finder data={data} open={open} first={focusDay} />}
      <div className="board">
        {duration === 1 ? (
          <div className="agenda">
            <div className="strip">
              {strip.map((day) => (
                <button
                  key={day.toMillis()}
                  onClick={() => setStart(day)}
                  aria-pressed={start.hasSame(day, "day")}
                >
                  {day.setLocale(tr.locale).toFormat("ccc")}
                  <span>{day.day}</span>
                </button>
              ))}
            </div>
            {cars.map((car) => {
              const items = visible.filter((b) => b.vehicleId === car.id);
              const overdue =
                today.hasSame(start, "day") &&
                data.bookings.find(
                  (b) =>
                    b.vehicleId === car.id && b.status === "out" && Date.parse(b.end) <= data.asOf,
                );
              return (
                <div className="day-row" key={car.id}>
                  <button className="vehicle" onClick={() => open({ kind: "car", vehicle: car })}>
                    <CarName vehicle={car} />
                  </button>
                  <div className="day-events">
                    {items.map((b) => (
                      <button
                        className={"block " + b.status}
                        key={b.id}
                        onClick={() => open({ kind: "details", booking: b })}
                      >
                        <strong>{b.title}</strong>
                        <span>
                          {Date.parse(b.end) > +start && tr(statuses[b.status]) + " · "}
                          {dayHours(b, start, tr)}
                          {b.turnaround > 0 &&
                            Date.parse(b.end) > +start &&
                            " · " + b.turnaround + tr(" min turnaround")}
                        </span>
                      </button>
                    ))}
                    {overdue && (
                      <button
                        className="link red"
                        onClick={() => open({ kind: "details", booking: overdue })}
                      >
                        {tr("Return overdue")}
                      </button>
                    )}
                    {!items.length &&
                      !overdue &&
                      (car.needsClearance ? (
                        <button onClick={() => open({ kind: "car", vehicle: car })}>
                          {tr("Needs clearance")}
                        </button>
                      ) : (
                        <button
                          className="free"
                          onClick={() =>
                            open({ kind: "new", date: start.toISODate()!, vehicleId: car.id })
                          }
                        >
                          <Plus />
                          {tr("Available")}
                        </button>
                      ))}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className={"schedule days-" + duration}>
            <div className="lane header">
              <div className="vehicle-head">
                {searching ? (
                  <input
                    ref={searchInput}
                    aria-label={tr("Search calendar")}
                    placeholder={tr("Car, plate or customer")}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                ) : (
                  <span>
                    {tr("Vehicles")} <b>{cars.length}</b>
                  </span>
                )}
                <button
                  className="icon"
                  aria-label={searching ? tr("Clear search") : tr("Search calendar")}
                  onClick={() => {
                    setQuery("");
                    setSearching(!searching);
                  }}
                >
                  {searching ? <X /> : <Search />}
                </button>
              </div>
              <div className="track">
                {dates.map((day) => (
                  <div
                    key={day.toMillis()}
                    className={"date " + (day.hasSame(today, "day") ? "selected" : "")}
                  >
                    {day.setLocale(tr.locale).toFormat("ccc")} <span>{day.day}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="rows">
              {cars.map((car) => (
                <div className="lane" key={car.id}>
                  <button className="vehicle" onClick={() => open({ kind: "car", vehicle: car })}>
                    <CarName vehicle={car} />
                    {car.needsClearance && (
                      <i title={tr("Awaiting clearance")} className="attention" />
                    )}
                  </button>
                  <div className="track">
                    {dates.map((day) => (
                      <button
                        key={day.toMillis()}
                        className={"cell " + (day.hasSame(today, "day") ? "selected" : "")}
                        aria-label={
                          tr("Book ") + car.model + " " + day.setLocale(tr.locale).toFormat("d LLL")
                        }
                        onClick={() =>
                          open({ kind: "new", vehicleId: car.id, date: day.toISODate()! })
                        }
                      >
                        <Plus />
                      </button>
                    ))}
                    {visible
                      .filter((b) => b.vehicleId === car.id)
                      .map((b) => (
                        <Bar
                          key={b.id}
                          booking={b}
                          start={start}
                          days={duration}
                          open={() => open({ kind: "details", booking: b })}
                        />
                      ))}
                  </div>
                </div>
              ))}
              {cars.length > 0 && marker >= 0 && marker < duration && (
                <div className="time-scale">
                  <div className="now" style={{ left: (marker / duration) * 100 + "%" }} />
                </div>
              )}
            </div>
          </div>
        )}
        {!cars.length && (
          <div className="empty">
            {data.vehicles.length ? (
              <>
                {tr("No vehicles match your filters.")}{" "}
                <button
                  className="link"
                  onClick={() => {
                    setStatus("");
                    setCategory("");
                    setQuery("");
                  }}
                >
                  {tr("Clear filters")}
                </button>
              </>
            ) : data.actor.role === "owner" ? (
              <button className="primary" onClick={() => open({ kind: "addCar" })}>
                <Plus />
                {tr("Add your first vehicle")}
              </button>
            ) : (
              tr("Your owner can add vehicles in Fleet.")
            )}
          </div>
        )}
      </div>
    </>
  );
}

export function Legend() {
  const tr = useText();

  return (
    <div className="legend">
      {categories.map((status) => (
        <span className={status} key={status}>
          <i />
          {tr(statuses[status])}
        </span>
      ))}
    </div>
  );
}

function Finder({
  data,
  open,
  first,
}: {
  data: Workspace;
  open: CalendarProps["open"];
  first: DateTime;
}) {
  const tr = useText();

  const { zone } = data.actor;
  const now = agencyTime(zone, data.asOf).startOf("minute");
  const initial = +first > +now ? first.set({ hour: 9 }) : now;
  const [start, setStart] = useState(fieldTime(initial));
  const [end, setEnd] = useState(fieldTime(initial.plus({ days: 1 })));
  const [type, choose] = useState("");
  const { valid, from, until } = validPeriod(start, end, zone);
  const cleaning = data.settings.turnaround;
  const error = !valid
    ? tr("Choose valid, unambiguous local times with the return after pickup.")
    : +until <= data.asOf
      ? tr("Choose a return time in the future.")
      : "";
  const available = error
    ? []
    : eligibleCars(data, +from, +until, cleaning).filter(
        (v) => !type || categoryKey(v.category) === type,
      );
  return (
    <section className="surface finder">
      <div className="surface-title">
        <h2>{tr("Check availability")}</h2>
        <small>
          {zone} {tr("· Full fleet")}
          {cleaning ? tr(" · Includes ") + cleaning + tr(" min turnaround") : ""}
        </small>
      </div>
      <div className="find-fields">
        <label>
          {tr("Available from")}
          <input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} />
        </label>
        <label>
          {tr("Available until")}
          <input type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} />
        </label>
        <label>
          {tr("Vehicle type")}
          <select value={type} onChange={(e) => choose(e.target.value)}>
            <option value="">{tr("All categories")}</option>
            {[...new Set(data.vehicles.map((v) => categoryKey(v.category)))].sort().map((c) => (
              <option key={c} value={c}>
                {tr.category(c)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="surface-title">
        <strong role="status">
          {error ||
            (available.length
              ? available.length +
                tr(" available") +
                (tr.locale === "fr" && available.length !== 1 ? "s" : "")
              : tr("No matches. Try different times or a different type."))}
        </strong>
        <div className="small-tools">
          {[1, 3, 7].map((days) => (
            <button
              key={days}
              className="outline"
              disabled={!from.isValid}
              aria-pressed={from.isValid && end === fieldTime(from.plus({ days }))}
              onClick={() => setEnd(fieldTime(from.plus({ days })))}
            >
              {days} {days === 1 ? tr("day") : tr("days")}
            </button>
          ))}
        </div>
      </div>
      {!!available.length && (
        <div className="matches">
          {available.map((car) => (
            <button
              key={car.id}
              title={tr("Start booking for these dates")}
              onClick={() => open({ kind: "new", vehicleId: car.id, start, end })}
            >
              <span className="visually-hidden">{tr("Book")} </span>
              <CarName vehicle={car} />
              <ArrowRight />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
