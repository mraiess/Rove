import { useText } from "@/components/appearance";
import { eligibleCars, validPeriod } from "@/lib/dispatch";
import { OptionSelector, PriceFields, parseTerms, Summary } from "./finance";
import { display, minor, type Terms } from "@/lib/money";
import { statuses } from "@/lib/types";
import { useState, type FormEvent } from "react";
import { Check, Pencil } from "lucide-react";
import { agencyTime, fieldTime, freeFor, localTime, type Booking, type Workspace } from "@/lib/types";
import { Badge, CarName, Thumb, Range, type Panel, type Commit } from "./common";

type FormPanel = Extract<Panel, { kind: "new" | "edit" | "details" }>;
type Props = {
  data: Workspace;
  panel: FormPanel;
  commit: Commit;
  done: (message: string, date?: string) => void;
  busy: boolean;
};

export function BookingForm({ data, panel, commit, done, busy }: Props) {
  const tr = useText();

  const { zone, role } = data.actor;
  const old = panel.kind === "edit" ? panel.booking : undefined;
  const draft = panel.kind === "new" ? panel : undefined;
  const today = agencyTime(zone, data.asOf);
  const day = draft?.date ? localTime(draft.date, zone) : today;
  const initial = day.hasSame(today, "day") ? today.startOf("minute") : day.set({ hour: 9 });
  const [start, setStart] = useState(
    draft?.start ?? fieldTime(old ? localTime(old.start, zone) : initial),
  );
  const [end, setEnd] = useState(
    draft?.end ?? fieldTime(old ? localTime(old.end, zone) : initial.plus({ days: 1 })),
  );
  const [vehicleId, setVehicleId] = useState(old?.vehicleId ?? draft?.vehicleId ?? "");
  const selectedCar = data.vehicles.find((car) => car.id === vehicleId);
  const [status, setStatus] = useState<string>(
    old?.status ?? (draft?.service ? "maintenance" : "confirmed"),
  );
  const { from, until, valid } = validPeriod(start, end, zone);
  const [options, setOptions] = useState<{ key: string; vehicleId: string; terms?: Terms }[]>(
    () => old?.alternatives.map((o) => ({ ...o, key: o.vehicleId })) ?? [],
  );
  const [priced, setPriced] = useState(!!old?.terms);
  const quote = status === "quote";
  const service = status === "maintenance";
  const [settings] = useState(data.settings);
  const turnaround = service ? 0 : (old?.turnaround ?? settings.turnaround);
  const changed = !old && settings.version !== data.settings.version;
  const available = valid ? eligibleCars(data, +from, +until, turnaround, old?.id, service) : [];
  const optionConflict =
    quote &&
    options.some(
      (o) =>
        o.vehicleId && (!available.some((v) => v.id === o.vehicleId) || vehicleId === o.vehicleId),
    );
  const conflict = vehicleId && !available.some((v) => v.id === vehicleId);
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = new FormData(e.currentTarget);
    const input = {
      ...(old && { id: old.id, revision: old.revision }),
      vehicleId,
      alternatives: quote
        ? options.map((o) => ({ vehicleId: o.vehicleId, terms: parseTerms(fields, o.key) }))
        : undefined,
      terms: !service && (priced || quote) ? parseTerms(fields) : null,
      status,
      title: fields.get("title"),
      instructions: fields.get("instructions") ?? "",
      settingsVersion: old ? undefined : settings.version,
      phone: fields.get("phone") ?? "",
      start: from.toUTC().toISO(),
      end: until.toUTC().toISO(),
    };
    if (!(await commit(old ? "reschedule" : "bookings", input))) return;
    done(
      quote
        ? tr("Quote saved in Bookings")
        : old
          ? tr("Booking updated")
          : service
            ? tr("Maintenance scheduled")
            : status === "hold"
              ? tr("Vehicle held for up to 24 hours")
              : tr("Booking confirmed"),
      start,
    );
  }
  return (
    <form className="stack" onSubmit={save}>
      {!old && (
        <label>
          {tr("Type")}
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="confirmed">{tr("Confirmed booking")}</option>
            <option value="quote">{tr("Quote · no hold")}</option>
            <option value="hold">{tr("Hold up to 24 hours")}</option>
            {role === "owner" && <option value="maintenance">{tr("Maintenance")}</option>}
          </select>
        </label>
      )}
      {draft?.repeat && !service && (
        <small>
          {tr("Contact and vehicle copied. Check the dates and enter the new rental terms.")}
        </small>
      )}
      <label>
        {service ? tr("Service description") : tr("Customer name")}
        <input
          required
          name="title"
          pattern={".*\\S.*"}
          maxLength={80}
          key={String(service)}
          defaultValue={old?.title ?? (service ? "" : draft?.repeat?.title)}
          placeholder={service ? tr("e.g. Tire replacement") : tr("Full name")}
        />
      </label>
      {!service && (
        <label>
          {tr("Phone (optional)")}
          <input
            name="phone"
            type="tel"
            maxLength={35}
            defaultValue={old?.phone ?? draft?.repeat?.phone}
          />
        </label>
      )}
      <div className="dates">
        <label>
          {service ? tr("Start") : tr("Pickup")}
          <input
            required
            type="datetime-local"
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </label>
        <label>
          {service ? tr("End") : tr("Return")}
          <input
            required
            type="datetime-local"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
        </label>
        <small>
          {tr("Local time in")} {zone}
        </small>
      </div>
      {!!turnaround && valid && (
        <small>
          {tr("Includes")} {turnaround} {tr("minutes for cleaning. Next pickup from")}{" "}
          {until.plus({ minutes: turnaround }).setLocale(tr.locale).toFormat("d LLL, HH:mm")}.
        </small>
      )}
      {changed && (
        <p role="alert" className="error">
          {tr("Agency settings changed. Reopen this form to see the new defaults.")}
        </p>
      )}
      {valid && +until <= data.asOf && (
        <p className="error">{tr("Select an end time in the future.")}</p>
      )}
      {!valid && (
        <p className="error">
          {tr("Choose valid, unambiguous local times with the end after the start.")}
        </p>
      )}
      <label>
        {tr("Vehicle")}
        <select required value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}>
          <option value="">
            {tr("Select a vehicle (")}
            {available.length}{" "}
            {tr.locale === "fr"
              ? available.length > 1
                ? "disponibles)"
                : "disponible)"
              : "available)"}
          </option>
          {data.vehicles.map((car) => {
            const free = available.includes(car);
            return (
              <option key={car.id} value={car.id} disabled={!free}>
                {car.model} · {car.plate}
                {!free ? tr(" · Unavailable") : ""}
              </option>
            );
          })}
        </select>
      </label>
      {selectedCar?.photoId && (
        <div className="car-line fleet-identity">
          <Thumb vehicle={selectedCar} />
          <strong>
            {selectedCar.model} · {selectedCar.plate}
          </strong>
        </div>
      )}
      {valid && (conflict || !available.length) && (
        <p className="error" role="alert">
          {available.length
            ? tr("This vehicle is unavailable. Select another from the list or adjust the dates.")
            : tr("No vehicles are available. Try different dates or check fleet clearance.")}
        </p>
      )}
      {valid && conflict && available.length > 0 && (
        <div className="alternatives">
          {available.slice(0, 3).map((car) => (
            <button
              key={car.id}
              type="button"
              className="outline"
              onClick={() => setVehicleId(car.id)}
            >
              {car.model} · {car.plate}
            </button>
          ))}
        </div>
      )}
      {!service && (
        <>
          <label>
            {tr("Pickup instructions")}
            <textarea
              name="instructions"
              maxLength={500}
              rows={2}
              defaultValue={old?.instructions ?? settings.instructions}
              placeholder={tr("Meeting point and contact for the customer")}
            />
          </label>
          {!quote && !old?.terms && (
            <label className="toggle">
              <input type="checkbox" checked={priced} onChange={(e) => setPriced(e.target.checked)} />
              {tr("Add pricing and deposit")}
            </label>
          )}
          {quote && (
            <small>
              {tr("Valid for up to 24 hours. Availability is checked again at acceptance.")}
            </small>
          )}
          {(priced || quote) && <PriceFields terms={old?.terms} currency={settings.currency} />}
          {quote &&
            options.map((o, index) => (
              <fieldset key={o.key} className="readings stack entry">
                <legend>
                  {tr("Option")} {index + 2}
                </legend>
                <label>
                  {tr("Alternative vehicle")}
                  <select
                    value={o.vehicleId}
                    required
                    onChange={(e) =>
                      setOptions(
                        options.map((item) =>
                          item.key === o.key ? { ...item, vehicleId: e.target.value } : item,
                        ),
                      )
                    }
                  >
                    <option value="">{tr("Select a different vehicle")}</option>
                    {data.vehicles.map((v) => (
                      <option
                        key={v.id}
                        value={v.id}
                        disabled={
                          !available.includes(v) ||
                          vehicleId === v.id ||
                          options.some((item) => item !== o && item.vehicleId === v.id)
                        }
                      >
                        {v.model} · {v.plate}
                      </option>
                    ))}
                  </select>
                </label>
                <PriceFields terms={o.terms} currency={settings.currency} prefix={o.key} />
                <button
                  className="link red"
                  type="button"
                  onClick={() => setOptions(options.filter((item) => item !== o))}
                >
                  {tr("Remove option")} {index + 2}
                </button>
              </fieldset>
            ))}
          {optionConflict && (
            <p role="alert" className="error">
              {tr("Choose a different available car for each option.")}
            </p>
          )}
          {quote && options.length < 3 && options.length + 1 < available.length && (
            <button
              type="button"
              className="outline"
              onClick={() => setOptions([...options, { key: crypto.randomUUID(), vehicleId: "" }])}
            >
              {tr("Add vehicle option")}
            </button>
          )}
        </>
      )}
      <button
        className="primary"
        disabled={
          busy ||
          changed ||
          optionConflict ||
          !!conflict ||
          !valid ||
          +until <= data.asOf ||
          !vehicleId
        }
      >
        <Check />
        {quote && !old
          ? tr("Save quote")
          : old
            ? tr("Save changes")
            : service
              ? tr("Schedule maintenance")
              : status === "hold"
                ? tr("Place hold")
                : tr("Confirm booking")}
      </button>
    </form>
  );
}

function HandoverAssignment({ data, b, busy, commit, done }: Omit<Props, "panel"> & { b: Booking }) {
  const tr = useText();

  const [selected, choose] = useState(b.assignedTo ?? "");
  const task = b.status === "out" ? tr("Return") : tr("Pickup");
  const owner = data.actor.role === "owner";
  const current = data.members.find((m) => m.id === b.assignedTo);
  const mine = b.assignedTo === data.actor.id;
  async function assign(assigneeId: string | null) {
    if (
      await commit("assign", {
        id: b.id,
        revision: b.revision,
        handoverVersion: b.handoverVersion,
        assigneeId,
      })
    )
      done(assigneeId ? task + tr(" assigned") : task + tr(" unassigned"));
  }
  if (owner)
    return (
      <div className="assignment">
        <label>
          {task} {tr("assigned to")}
          <select value={selected} onChange={(e) => choose(e.target.value)}>
            <option value="">{tr("Unassigned")}</option>
            {data.members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.name}
                {member.id === data.actor.id ? tr(" (you)") : ""}
              </option>
            ))}
          </select>
        </label>
        <button
          className="outline"
          disabled={busy || selected === (b.assignedTo ?? "")}
          onClick={() => assign(selected || null)}
        >
          {tr("Save assignment")}
        </button>
      </div>
    );
  return (
    <div className="pair">
      <small>
        {task} · {current?.name ?? tr("Unassigned")}
      </small>
      {(!b.assignedTo || mine) && (
        <button className="link" disabled={busy} onClick={() => assign(mine ? null : data.actor.id)}>
          {mine ? tr("Release handover") : tr("Take handover")}
        </button>
      )}
    </div>
  );
}

export function BookingDetail({
  data,
  b,
  open,
  commit,
  done,
  busy,
}: Omit<Props, "panel"> & { b: Booking; open: (p: Panel) => void }) {
  const tr = useText();

  const [cancelling, confirmCancel] = useState(false);
  const [choice, select] = useState(0);
  const vehicles = [{ vehicleId: b.vehicleId, terms: b.terms! }, ...b.alternatives].map((o) => ({
    ...data.vehicles.find((v) => v.id === o.vehicleId)!,
    terms: o.terms,
  }));
  const car = vehicles[choice];
  const selection = car.terms;
  const zone = data.actor.zone;
  const canPickup = data.asOf >= Date.parse(b.start) && data.asOf < Date.parse(b.end);
  const canEdit =
    !b.previous.length &&
    (b.status === "quote" ||
      b.status === "confirmed" ||
      b.status === "hold" ||
      (b.status === "maintenance" && data.actor.role === "owner"));
  async function change(action: string, message: string) {
    if (!(await commit("transition", { id: b.id, revision: b.revision, action, choice }))) return;
    done(message);
  }
  return (
    <div className="stack">
      <div className="pair">
        <h3>{b.title}</h3>
        <Badge status={b.status} />
      </div>
      {vehicles.length > 1 ? (
        <OptionSelector options={vehicles} choice={choice} select={select} disabled={busy} />
      ) : (
        <div className="car-line">
          <CarName vehicle={car} />
        </div>
      )}
      <div>
        <strong>
          <Range booking={b} zone={zone} />
        </strong>
        <small>{zone}</small>
      </div>
      {!!b.turnaround && ["hold", "confirmed", "out", "quote"].includes(b.status) && (
        <small>
          {tr("Turnaround ·")} {b.turnaround} {tr("min after return, until")}{" "}
          {localTime(b.blockedUntil, zone).setLocale(tr.locale).toFormat("d LLL, HH:mm")}
        </small>
      )}
      {b.instructions && <p className="terms">{b.instructions}</p>}
      {["confirmed", "out"].includes(b.status) && (
        <HandoverAssignment data={data} b={b} busy={busy} commit={commit} done={done} />
      )}
      {b.phone && (
        <div>
          {tr("Contact ·")} {b.phone}
        </div>
      )}
      {["hold", "quote"].includes(b.status) && b.expires && (
        <p>
          {tr("Offer expires")}{" "}
          {localTime(b.expires, zone).setLocale(tr.locale).toFormat("d MMM, HH:mm")}
        </p>
      )}
      {b.returned && (
        <p>
          {tr("Returned")} {localTime(b.returned, zone).setLocale(tr.locale).toFormat("d MMM, HH:mm")}
        </p>
      )}
      {b.status === "out" && Date.parse(b.end) < data.asOf && (
        <p className="error">{tr("Return overdue")}</p>
      )}
      {b.status === "confirmed" && car.needsClearance && (
        <p className="error">{tr("Clear this vehicle in Fleet before pickup.")}</p>
      )}
      {selection && (
        <>
          <Summary terms={selection} ledger={b.ledger} cancelled={b.status === "cancelled"} />
          {selection.conditions && <p className="terms">{selection.conditions}</p>}
        </>
      )}
      {!b.service && ["confirmed", "out", "returned", "cancelled"].includes(b.status) && (
        <button className="outline" onClick={() => open({ kind: "ledger", booking: b })}>
          {b.terms ? tr("Payments and deposit") : tr("Set price and deposit")}
        </button>
      )}
      {b.history.length > 1 && (
        <details>
          <summary>{tr("Agreement history")}</summary>
          {[...b.history].reverse().map((h) => (
            <div key={h.revision} className="entry">
              <strong>
                {tr("Revision")} {h.revision} · {tr(statuses[h.status])}
              </strong>
              <small>
                {data.vehicles.find((v) => v.id === h.vehicleId)?.model} ·{" "}
                {localTime(h.start, zone).setLocale(tr.locale).toFormat("dd LLL yyyy HH:mm")} –{" "}
                {localTime(h.end, zone).setLocale(tr.locale).toFormat("dd LLL yyyy HH:mm")}
              </small>
              {h.alternatives.map((o) => (
                <small key={o.vehicleId}>
                  {tr("Option ·")} {data.vehicles.find((v) => v.id === o.vehicleId)?.model} ·{" "}
                  {display(o.terms.rental, o.terms.currency, tr.locale)} {tr("· Advance")}{" "}
                  {display(o.terms.advance, o.terms.currency, tr.locale)} {tr("· Deposit")}{" "}
                  {display(o.terms.deposit, o.terms.currency, tr.locale)}
                  <br />
                  {o.terms.conditions}
                </small>
              ))}
              {h.instructions && <small>{h.instructions}</small>}
              {h.terms && (
                <small>
                  {display(h.terms.rental, h.terms.currency, tr.locale)} {tr("· Advance")}{" "}
                  {display(h.terms.advance, h.terms.currency, tr.locale)} {tr("· Deposit")}{" "}
                  {display(h.terms.deposit, h.terms.currency, tr.locale)}
                  <br />
                  {h.terms.conditions}
                </small>
              )}
            </div>
          ))}
        </details>
      )}
      {!b.service && (
        <button className="outline" onClick={() => open({ kind: "share", booking: b })}>
          {tr("Customer trip")}
          {b.requests.some((r) => !r.answer && !r.decision) ? tr(" · Reply needed") : ""}
        </button>
      )}
      {!b.service && ["returned", "cancelled", "expired"].includes(b.status) && (
        <button
          className="outline"
          onClick={() =>
            open({ kind: "new", vehicleId: b.vehicleId, repeat: { title: b.title, phone: b.phone } })
          }
        >
          {tr("Book again")}
        </button>
      )}
      {((b.status === "confirmed" && canPickup && !car.needsClearance) || b.status === "out") && (
        <button className="primary" onClick={() => open({ kind: "inspect", booking: b })}>
          {b.status === "out" ? tr("Return inspection") : tr("Pickup inspection")}
        </button>
      )}
      {(b.status === "out" || (b.status === "confirmed" && b.previous.length > 0)) && (
        <button className="outline" onClick={() => open({ kind: "extend", booking: b })}>
          {tr("Extend rental")}
        </button>
      )}
      {(b.inspections.length > 0 || b.previous.length > 0) && (
        <button className="outline" onClick={() => open({ kind: "compare", booking: b })}>
          {tr("Compare condition")}
        </button>
      )}
      {cancelling ? (
        <>
          <p>{tr("Release this time slot and keep the cancellation in the booking history?")}</p>
          <button
            className="danger"
            disabled={busy}
            onClick={() => change("cancel", tr("Booking cancelled"))}
          >
            {tr("Confirm cancellation")}
          </button>
          <button className="outline" onClick={() => confirmCancel(false)}>
            {tr("Go back")}
          </button>
        </>
      ) : (
        <>
          {b.status === "confirmed" && !canPickup && (
            <small>
              {tr("Pickup is available during the booked period.")}{" "}
              {b.previous.length
                ? tr("Extend the rental if the return time has passed.")
                : tr("Edit the times for an early handover.")}
            </small>
          )}
          {b.status === "confirmed" &&
            canPickup &&
            !data.settings.guided &&
            !b.previous.length &&
            !b.photos.length && (
              <button
                className="outline"
                disabled={busy || car.needsClearance}
                onClick={() => change("pickup", tr("Vehicle on rent"))}
              >
                {tr("Record pickup")}
              </button>
            )}
          {["hold", "quote"].includes(b.status) && (
            <button
              className="primary"
              disabled={busy}
              onClick={() => change("confirm", tr("Booking confirmed"))}
            >
              {tr("Confirm booking")}
            </button>
          )}
          {b.status === "out" &&
            !data.settings.guided &&
            !b.photos.length &&
            !b.inspections.length && (
              <button
                className="outline"
                disabled={busy}
                onClick={() => change("return", tr("Returned · Clear the car in Fleet when ready"))}
              >
                {tr("Record return")}
              </button>
            )}
          {canEdit && (
            <div className="pair">
              <button
                className="outline"
                disabled={busy}
                onClick={() => open({ kind: "edit", booking: b })}
              >
                <Pencil />
                {tr("Edit details")}
              </button>
              <button className="link red" disabled={busy} onClick={() => confirmCancel(true)}>
                {b.status === "maintenance" ? tr("Cancel maintenance") : tr("Cancel booking")}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function Extension({ b, data, busy, commit, done }: Omit<Props, "panel"> & { b: Booking }) {
  const tr = useText();

  const [end, setEnd] = useState(fieldTime(localTime(b.end, data.actor.zone).plus({ days: 1 })));
  const [extra, setExtra] = useState("0");
  const next = localTime(end, data.actor.zone);
  const valid =
    next.isValid &&
    fieldTime(next) === end &&
    next.getPossibleOffsets().length === 1 &&
    +next > Math.max(Date.parse(b.end), data.asOf);
  const free = freeFor(data.bookings, b.vehicleId, Date.parse(b.end), +next, b.id, b.turnaround);
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        if (
          await commit("extend", {
            id: b.id,
            revision: b.revision,
            end: next.toUTC().toISO(),
            extra: minor(extra),
          })
        )
          done(tr("Return time updated"));
      }}
    >
      <p>
        {b.title} {tr("· Currently due")}{" "}
        {localTime(b.end, data.actor.zone).setLocale(tr.locale).toFormat("d MMM yyyy, HH:mm")}
      </p>
      <label>
        {tr("New return time")}
        <input type="datetime-local" required value={end} onChange={(e) => setEnd(e.target.value)} />
      </label>
      {!valid && <p className="error">{tr("Choose a later, unambiguous time.")}</p>}
      {valid && !free && (
        <p className="error">{tr("Another booking or maintenance block overlaps the extension.")}</p>
      )}
      {b.terms && (
        <>
          <label>
            {tr("Additional rental fee (")}
            {b.terms.currency})
            <input
              type="number"
              required
              min="0"
              step="0.01"
              value={extra}
              onChange={(e) => setExtra(e.target.value)}
            />
          </label>
          <p>
            {tr("Revised total ·")}{" "}
            {display(b.terms.rental + Math.max(0, minor(extra)), b.terms.currency, tr.locale)}
          </p>
        </>
      )}
      <button disabled={!valid || !free || busy} className="primary">
        {tr("Confirm agreed extension")}
      </button>
    </form>
  );
}
