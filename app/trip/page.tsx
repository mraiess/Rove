"use client";
import { Skeleton } from "@/components/journey";
import { useText, PreferencesBar } from "@/components/appearance";

import { useState, useRef, useSyncExternalStore, type FormEvent } from "react";
import {
  RefreshCw,
  CalendarPlus,
  Check,
  Printer,
  ArrowRight,
  Download,
  LockKeyhole,
} from "lucide-react";
import { visit, feedback, RequestError } from "@/lib/client";
import { fieldTime, localTime, type Trip } from "@/lib/types";
import { tripCalendar } from "@/lib/trip-calendar";
import { balances, display, movementNames, entryReference } from "@/lib/money";
import { Brand, Thumb, Badge } from "@/components/common";
import { Comparison } from "@/components/inspection";
import { OptionSelector, Summary } from "@/components/finance";

function observeLink(changed: () => void) {
  window.addEventListener("hashchange", changed);
  return () => window.removeEventListener("hashchange", changed);
}

export default function TripPage() {
  const tr = useText();

  const token = useSyncExternalStore(
    observeLink,
    () => location.hash.slice(1),
    () => null,
  );
  const [session, reset] = useState(0);
  if (!token)
    return (
      <main className="access">
        <PreferencesBar />
        <div className="access-box">
          <Brand />
          {token === null ? (
            <Skeleton />
          ) : (
            <>
              <h1>{tr("Trip link missing")}</h1>
              <p>{tr("Open the complete link you received from the agency.")}</p>
            </>
          )}
        </div>
      </main>
    );
  return <TripView key={token + "-" + session} token={token} lock={() => reset((n) => n + 1)} />;
}

function TripView({ token, lock }: { token: string; lock: () => void }) {
  const tr = useText();

  const [trip, setTrip] = useState<Trip>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState("");
  const [choice, select] = useState(0);
  const [message, setMessage] = useState("");
  const [key, setKey] = useState("");
  const [change, setChange] = useState("");
  const [desired, setDesired] = useState("");
  const [inspectionId, setInspectionId] = useState("");
  const sending = useRef(false);
  async function send(payload: object) {
    if (sending.current) return false;
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      const updated = await visit({ token, code, ...payload });
      if (updated.booking.revision !== trip?.booking.revision) select(0);
      setTrip(updated);
      return true;
    } catch (err) {
      if (err instanceof RequestError && (err.status === 403 || err.status === 429)) {
        setTrip(undefined);
        setCode("");
        setMessage("");
        setDesired("");
        setInspectionId("");
        setChange("");
        setKey("");
      }
      setError(feedback(err));
      return false;
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!trip) return;
    const payload = change
      ? {
          action: "change",
          change,
          key,
          message,
          revision: trip.booking.revision,
          desired: localTime(desired, trip.zone).toUTC().toISO(),
        }
      : { action: "request", message, key, inspectionId: inspectionId || undefined };
    if (await send(payload)) {
      setChange("");
      setDesired("");
      setMessage("");
      setInspectionId("");
    }
  }
  if (!trip)
    return (
      <main className="access">
        <PreferencesBar />
        <form
          className="access-box"
          onSubmit={(e) => {
            e.preventDefault();
            void send({});
          }}
        >
          <Brand />
          <h1>{tr("Open your trip")}</h1>
          <label>
            {tr("Access code")}
            <input
              autoComplete="one-time-code"
              maxLength={20}
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </label>
          <small>{tr("Use the code provided by your rental agency.")}</small>
          {error && (
            <p role="alert" className="error">
              {tr(error)}
            </p>
          )}
          <button className="primary" disabled={busy}>
            {tr("View trip")}
            <ArrowRight />
          </button>
        </form>
      </main>
    );
  const { booking: b, company, zone, ledger, requests } = trip;
  const fmt = (when: string) =>
    localTime(when, zone).setLocale(tr.locale).toFormat("ccc d LLL yyyy, HH:mm");
  const reports = [...trip.previous, trip].flatMap((car) =>
    car.inspections.map((i) => ({
      id: i.id,
      label:
        car.plate +
        " · " +
        (i.phase === "pickup" ? tr("Pickup inspection") : tr("Return inspection")),
    })),
  );
  const options = [
    {
      model: trip.model,
      plate: trip.plate,
      picture: trip.picture,
      catalogueImage: trip.catalogueImage,
      terms: b.terms!,
    },
    ...trip.alternatives,
  ];
  const selected = options[choice].terms;
  const pending = requests.some((r) => r.change && !r.decision);
  const eligible =
    !pending && (b.status === "out" || (b.status === "confirmed" && !trip.previous.length));
  const when = localTime(desired, zone);
  const valid =
    !change ||
    (eligible &&
      when.isValid &&
      fieldTime(when) === desired &&
      when.getPossibleOffsets().length === 1 &&
      ((change === "extension" && b.status === "out" && +when > Date.parse(b.end)) ||
        (change === "pickup" &&
          b.status === "confirmed" &&
          +when > Date.parse(b.start) &&
          +when < Date.parse(b.end))));
  function savePass() {
    const content = [
      company + " · #" + b.reference,
      tr("Pickup · ") + fmt(b.start) + " · " + zone,
      b.instructions,
    ].join("\n\n");
    saveFile(content, "text/plain", "pickup-" + b.reference + ".txt");
  }
  function saveFile(content: string, mime: string, filename: string) {
    const url = URL.createObjectURL(new Blob([content], { type: mime + ";charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  }
  const offer = ["quote", "hold"].includes(b.status);
  const scheduled = b.status === "confirmed" || b.status === "out";
  const stage = offer ? 0 : b.status === "confirmed" ? 1 : b.status === "out" ? 2 : 3;
  const money = balances(ledger);
  const next =
    b.status === "cancelled"
      ? tr("This booking was cancelled.")
      : b.status === "expired"
        ? tr("This offer expired. Contact the agency for a new one.")
        : offer
          ? tr("Check the dates, vehicle and terms before you accept.")
          : pending
            ? tr("Your change is awaiting a decision. The times below still apply.")
            : b.status === "confirmed"
              ? selected && selected.advance > money.rental
                ? tr("An advance is still due. Contact the agency to arrange payment.")
                : tr("Check the pickup time and review the details with the agency.")
              : b.status === "out"
                ? tr("Check the return time below. Request an extension here if you need more time.")
                : money.pending
                  ? tr("The agency is reviewing a possible deposit deduction.")
                  : money.held
                    ? tr("A deposit balance is still held. See the statement below.")
                    : tr("Keep a copy of your trip record for your files.");
  return (
    <main className="trip">
      <PreferencesBar />
      <div className="pair">
        <Brand />
        <div className="trip-tools">
          <button
            disabled={busy}
            className="outline"
            onClick={() => send({})}
            aria-label={tr("Refresh")}
          >
            <RefreshCw />
            <span>{tr("Refresh")}</span>
          </button>
          <button className="outline" onClick={lock} aria-label={tr("Lock trip")}>
            <LockKeyhole />
            {tr("Lock trip")}
          </button>
        </div>
      </div>
      <div className="pair">
        <div>
          <small>
            {company} · #{b.reference}
          </small>
          <h1>{tr("Your trip")}</h1>
        </div>
        <Badge status={b.status} />
      </div>
      {error && (
        <p role="alert" className="error">
          {tr(error)}
        </p>
      )}
      <section className="stack">
        <div className="trip-guide">
          {(offer || scheduled || b.status === "returned") && (
            <ol aria-label={tr("Trip progress")}>
              {[tr("Offer"), tr("Booked"), tr("Driving"), tr("Drop-off")].map((label, i) => (
                <li
                  key={label}
                  aria-current={i === stage ? "step" : undefined}
                  className={i <= stage ? "reached" : ""}
                >
                  <span>{i < stage ? <Check size={14} aria-hidden="true" /> : i + 1}</span>
                  {label}
                </li>
              ))}
            </ol>
          )}
          <p>{next}</p>
        </div>
        {offer && options.length > 1 ? (
          <OptionSelector options={options} choice={choice} select={select} disabled={busy} />
        ) : (
          <div className="car-line">
            <Thumb vehicle={trip} />
            <div>
              <h2>{trip.model}</h2>
              <small>{trip.plate}</small>
            </div>
          </div>
        )}
        <div className="prices">
          <div>
            <small>{tr("Pickup")}</small>
            <time dateTime={b.start}>
              <strong>
                {localTime(b.start, zone).setLocale(tr.locale).toFormat("ccc d LLL yyyy")}
              </strong>{" "}
              <span>{localTime(b.start, zone).setLocale(tr.locale).toFormat("HH:mm")}</span>
            </time>
          </div>
          <div>
            <small>{tr("Return")}</small>
            <time dateTime={b.end}>
              <strong>
                {localTime(b.end, zone).setLocale(tr.locale).toFormat("ccc d LLL yyyy")}
              </strong>{" "}
              <span>{localTime(b.end, zone).setLocale(tr.locale).toFormat("HH:mm")}</span>
            </time>
          </div>
        </div>
        <small>
          {tr("Local time in")} {zone}
        </small>
        {scheduled && (
          <div className="add-calendar">
            <button
              className="outline"
              onClick={() =>
                saveFile(
                  tripCalendar(b, new Date(), tr.locale),
                  "text/calendar",
                  "rental-" + b.reference + ".ics",
                )
              }
            >
              <CalendarPlus />
              {tr("Add to calendar")}
            </button>
            <small>{tr("One-time download. Update your calendar if the times change.")}</small>
          </div>
        )}
        {b.instructions && (
          <div className="entry">
            <h3>{tr("Pickup instructions")}</h3>
            <p className="terms">{b.instructions}</p>
            {b.status === "confirmed" && (
              <button className="outline" onClick={savePass}>
                <Download />
                {tr("Save pickup details offline")}
              </button>
            )}
          </div>
        )}
        {b.returned && (
          <p>
            {tr("Vehicle received")} {fmt(b.returned)}
          </p>
        )}
        {selected && (
          <>
            {selected.conditions && <p className="terms">{selected.conditions}</p>}
            <Summary terms={selected} ledger={ledger} cancelled={b.status === "cancelled"} />
            {offer && b.expires && (
              <>
                <small>
                  {b.status === "hold" ? tr("Vehicle held") : tr("Subject to availability")}{" "}
                  {tr("until")} {fmt(b.expires)}
                </small>
                <button
                  disabled={busy}
                  className="primary"
                  onClick={() => send({ action: "accept", revision: b.revision, choice })}
                >
                  {tr("Accept terms and book")}
                </button>
              </>
            )}
            {ledger.map((e) => (
              <div key={e.id} className="entry">
                <div className="pair">
                  <b>{tr(movementNames[e.kind])}</b>
                  {display(e.amount, b.terms!.currency, tr.locale)}
                </div>
                <small>
                  {entryReference(b.reference, ledger, e, tr.locale)} · {fmt(e.recordedAt)} {e.method}
                </small>
                {e.note && <p>{e.note}</p>}
              </div>
            ))}
          </>
        )}
        <button className="outline" onClick={() => window.print()}>
          <Printer />
          {tr("Print trip record")}
        </button>
      </section>
      {(trip.inspections.length > 0 || trip.previous.length > 0) && (
        <section className="stack">
          <h2>{tr("Condition report")}</h2>
          <Comparison
            previous={trip.previous}
            photos={trip.photos}
            inspections={trip.inspections}
            zone={zone}
            access={{ token, code }}
            disabled={busy}
            acknowledge={(inspectionId) =>
              void send({ action: "acknowledge", revision: b.revision, inspectionId })
            }
          />
        </section>
      )}
      <section className="stack">
        <h2>{tr("Requests")}</h2>
        {requests.map((r) => (
          <div className="entry" key={r.id}>
            <small>{fmt(r.sentAt)}</small>
            {r.subject && <b>{tr(r.subject)}</b>}
            {r.desired && (
              <b>
                {r.change === "extension" ? tr("Later return") : tr("Later pickup")} ·{" "}
                {fmt(r.desired)}
              </b>
            )}
            <p>{r.message}</p>
            <strong className="angle">
              {r.decision ? tr(r.decision) : r.answer ? tr("Agency reply") : tr("Awaiting reply")}
              {r.resultRevision && tr(" · Agreement ") + r.resultRevision}
            </strong>
            {r.change && !r.decision && (
              <button
                className="link red"
                disabled={busy}
                onClick={() => {
                  if (window.confirm(tr("Withdraw this schedule change request?")))
                    void send({ action: "withdraw", requestId: r.id });
                }}
              >
                {tr("Withdraw time request")}
              </button>
            )}
            {r.answer && <p>{r.answer}</p>}
          </div>
        ))}
        <form className="stack" onSubmit={submit}>
          {(eligible || change) && (
            <label>
              {tr("Request type")}
              <select
                value={change}
                onChange={(e) => {
                  const kind = e.target.value;
                  setChange(kind);
                  setKey(crypto.randomUUID());
                  setInspectionId("");
                  setDesired(
                    kind
                      ? fieldTime(
                          kind === "pickup"
                            ? localTime(b.start, zone).plus({ hours: 1 })
                            : localTime(b.end, zone).plus({ days: 1 }),
                        )
                      : "",
                  );
                }}
              >
                <option value="">{tr("Question or concern")}</option>
                {b.status === "confirmed" && <option value="pickup">{tr("Later pickup")}</option>}
                {b.status === "out" && <option value="extension">{tr("Extend rental")}</option>}
              </select>
            </label>
          )}
          {change && (
            <>
              <label>
                {change === "pickup" ? tr("Requested pickup time") : tr("Requested return time")}
                <input
                  type="datetime-local"
                  value={desired}
                  required
                  onChange={(e) => {
                    setDesired(e.target.value);
                    setKey(crypto.randomUUID());
                  }}
                />
              </label>
              <small>
                {tr("Local time in")} {zone}
                {tr(". This request keeps your current price and needs agency approval.")}
              </small>
              {!valid && (
                <p className="error">
                  {tr("Choose a valid later time for the current rental or switch to a question.")}
                </p>
              )}
            </>
          )}
          {!change && reports.length > 0 && (
            <label>
              {tr("Concerning")}
              <select
                value={inspectionId}
                onChange={(e) => {
                  setInspectionId(e.target.value);
                  setKey(crypto.randomUUID());
                }}
              >
                <option value="">{tr("My rental or statement")}</option>
                {reports.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            {tr("Ask about a change or charge")}
            <textarea
              value={message}
              rows={3}
              required
              maxLength={500}
              onChange={(e) => {
                setMessage(e.target.value);
                setKey(crypto.randomUUID());
              }}
            />
          </label>
          <small>{tr("Your current terms apply until your agency confirms a change.")}</small>
          <button className="outline" disabled={busy || !message.trim() || !valid}>
            {tr("Submit request")}
          </button>
        </form>
      </section>
    </main>
  );
}
