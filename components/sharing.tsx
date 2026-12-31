import { useText } from "@/components/appearance";
import { useState } from "react";
import { Copy, KeyRound } from "lucide-react";
import type { Booking } from "@/lib/types";
import { freeFor, localTime } from "@/lib/types";
import type { ActionProps, ViewProps } from "./operations";

export function Sharing({ b, commit, busy, data }: ActionProps & ViewProps & { b: Booking }) {
  const tr = useText();

  const [link, setLink] = useState<{ url: string; code: string }>();
  const [copied, setCopied] = useState(false);
  const fmt = (time: string) =>
    localTime(time, data.actor.zone).setLocale(tr.locale).toFormat("d LLL yyyy, HH:mm");
  async function issue() {
    if (
      b.linkExpiry &&
      !window.confirm(tr("Replace the link and immediately disable the previous one?"))
    )
      return;
    const result = await commit("share", { id: b.id, revision: b.revision });
    if (result?.token && result.code) {
      setCopied(false);
      setLink({ url: location.origin + "/trip#" + result.token, code: result.code });
    }
  }
  return (
    <div className="stack">
      <h3>
        {b.title} · #{b.reference}
      </h3>
      {link && (
        <>
          <label>
            {tr("Trip link")}
            <input
              aria-label={tr("Trip link")}
              value={link.url}
              readOnly
              onFocus={(e) => e.target.select()}
            />
          </label>
          <button
            className="outline"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(link.url);
                setCopied(true);
              } catch {
                window.prompt(tr("Copy trip link"), link.url);
              }
            }}
          >
            <Copy />
            {copied ? tr("Copied") : tr("Copy link")}
          </button>
          <div className="summary">
            <span>{tr("Access code")}</span>
            <strong className="access-code">{link.code}</strong>
          </div>
          <p>{tr("Give the code to the customer separately. Copy it before closing this window.")}</p>
        </>
      )}
      {b.linkPausedUntil && Date.parse(b.linkPausedUntil) > data.asOf && (
        <p className="error" role="alert">
          {tr("Access paused after incorrect codes. Try again at")}{" "}
          {localTime(b.linkPausedUntil, data.actor.zone).setLocale(tr.locale).toFormat("HH:mm:ss")}{" "}
          {tr("or replace the link.")}
        </p>
      )}
      {b.linkExpiry && (
        <small>
          {tr("Access expires")}{" "}
          {localTime(b.linkExpiry, data.actor.zone)
            .setLocale(tr.locale)
            .toFormat("d MMM yyyy, HH:mm")}
        </small>
      )}
      {!link && (
        <>
          <p>
            {tr(
              "Customers can review terms, accept priced offers, follow charges and send requests. Each new link replaces the previous one.",
            )}
          </p>
          <button className="primary" onClick={issue} disabled={busy}>
            <KeyRound />
            {b.linkExpiry ? tr("Replace link") : tr("Create private link")}
          </button>
        </>
      )}
      {b.linkExpiry && (
        <button
          className="link red"
          disabled={busy}
          onClick={async () => {
            if (!window.confirm(tr("Disable this customer’s link immediately?"))) return;
            if (await commit("unshare", { id: b.id, revision: b.revision })) setLink(undefined);
          }}
        >
          {tr("Revoke customer access")}
        </button>
      )}
      {b.requests.length > 0 && <h3>{tr("Customer requests")}</h3>}
      {b.requests.map((r) => {
        const conflict =
          r.change === "extension" &&
          r.desired &&
          !freeFor(
            data.bookings,
            b.vehicleId,
            Date.parse(b.end),
            Date.parse(r.desired),
            b.id,
            b.turnaround,
          );
        return (
          <div className="entry" key={r.id}>
            <small>{fmt(r.sentAt)}</small>
            {r.subject && <strong>{tr(r.subject)}</strong>}
            {r.desired && (
              <>
                <strong>
                  {r.change === "extension" ? tr("Later return") : tr("Later pickup")} ·{" "}
                  {fmt(r.desired)}
                </strong>
                {!r.decision && (
                  <small>
                    {tr("Currently")} {fmt(r.change === "extension" ? b.end : b.start)} ·{" "}
                    {data.actor.zone}
                  </small>
                )}
              </>
            )}
            <p>{r.message}</p>
            {r.decision && (
              <strong className="angle">
                {tr(r.decision)}
                {r.resultRevision && tr(" · Agreement ") + r.resultRevision}
              </strong>
            )}
            {r.answer ? (
              <p>
                {tr("Reply ·")} {r.answer}
              </p>
            ) : (
              !r.decision && (
                <form
                  className="stack"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const input = new FormData(e.currentTarget);
                    await commit(r.change ? "decide" : "reply", {
                      id: b.id,
                      revision: b.revision,
                      requestId: r.id,
                      answer: input.get("answer"),
                      decision: input.get("decision") ?? undefined,
                    });
                  }}
                >
                  {r.change && (
                    <>
                      {conflict && (
                        <p className="error">
                          {tr(
                            "This extension conflicts with another booking or turnaround. Review the calendar before approving.",
                          )}
                        </p>
                      )}
                      <label>
                        {tr("Decision")}
                        <select name="decision" required defaultValue="">
                          <option value="" disabled>
                            {tr("Choose a response")}
                          </option>
                          <option value="approved" disabled={!!conflict}>
                            {tr("Approve at current price")}
                          </option>
                          <option value="declined">{tr("Decline change")}</option>
                        </select>
                      </label>
                      <small>
                        {tr(
                          "Approval changes the agreed time immediately. The rental total and deposit stay the same.",
                        )}
                      </small>
                    </>
                  )}
                  <label>
                    {tr("Response")}
                    <textarea name="answer" maxLength={500} required />
                  </label>
                  {!r.change && (
                    <small>{tr("Apply any agreed changes in the booking before replying.")}</small>
                  )}
                  <button className="outline" disabled={busy}>
                    {r.change ? tr("Confirm decision") : tr("Post reply")}
                  </button>
                </form>
              )
            )}
          </div>
        );
      })}
    </div>
  );
}
