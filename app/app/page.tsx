"use client";
import { Skeleton } from "@/components/journey";
import { useText, PreferencesBar } from "@/components/appearance";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  CircleCheck,
  ShieldCheck,
  LayoutDashboard,
  Wallet,
  Bell,
  CalendarDays,
  CarFront,
  ChevronDown,
  ClipboardList,
  LogOut,
  Plus,
  Search,
  Users,
  UserPlus,
} from "lucide-react";
import { DateTime } from "luxon";
import { agencyTime, localTime, type Workspace } from "@/lib/types";
import { feedback, post, read, RequestError } from "@/lib/client";
import { Overview, AgencySettings, ActivityFeed, Transfers } from "@/components/overview";
import { daily, type FleetState } from "@/lib/dispatch";
import { Manifest } from "@/components/charts";
import { InspectionDrafts, useInspectionDrafts } from "@/components/drafts";
import { Comparison, InspectionPanel } from "@/components/inspection";
import { Sharing } from "@/components/sharing";
import { Payments, Deposits } from "@/components/finance";
import { Security } from "@/components/security";
import { Access } from "@/components/access";
import { Calendar, Legend } from "@/components/calendar";
import { BookingDetail, BookingForm, Extension } from "@/components/booking";
import { VehiclePhotoForm } from "@/components/vehicle-photo";
import { Bookings, Fleet, Invite, Team, VehicleDetail } from "@/components/operations";
import { Brand, Modal, type Commit, type Panel } from "@/components/common";

const navigation = {
  Overview: LayoutDashboard,
  Calendar: CalendarDays,
  Bookings: ClipboardList,
  Fleet: CarFront,
  Deposits: Wallet,
  Team: Users,
};
type View = keyof typeof navigation;
function deskView(owner: boolean): View {
  const requested = location.hash.slice(1).toLowerCase();
  return (
    (Object.keys(navigation) as View[]).find(
      (key) => key.toLowerCase() === requested && (owner || key !== "Team"),
    ) ?? "Calendar"
  );
}
const titles = {
  manifest: "Schedule details",
  drafts: "Inspection drafts",
  settings: "Agency settings",
  activity: "Agency activity",
  transfer: "Import and export",
  extend: "Extend rental",
  inspect: "Vehicle inspection",
  compare: "Condition report",
  share: "Customer trip",
  ledger: "Payments and deposit",
  new: "New booking",
  edit: "Edit booking",
  car: "Vehicle details",
  editPhoto: "Vehicle photo",
  addCar: "Add vehicle",
  invite: "Invite employee",
  search: "Search bookings",

  account: "Your account",
  security: "Password and recovery",
};

export default function Home() {
  const tr = useText();

  const [data, setData] = useState<Workspace>();
  const [access, setAccess] = useState<{ invite: string; local: boolean }>();
  const [error, setError] = useState("");
  const boot = useRef<Promise<Workspace> | null>(null);
  const enter = useCallback(async () => {
    const current = await read();
    setData(current);
    setAccess(undefined);
    history.replaceState(null, "", location.pathname);
  }, []);
  useEffect(() => {
    const invite = new URLSearchParams(location.hash.slice(1)).get("invite");
    if (invite) {
      queueMicrotask(() => setAccess({ invite, local: false }));
      return;
    }
    boot.current ??= read();
    boot.current.then(setData).catch((err) => {
      if (err instanceof RequestError && err.status === 401)
        setAccess({ invite: "", local: err.demo });
      else setError(feedback(err));
    });
  }, []);
  if (access) return <Access {...access} enter={enter} />;
  if (!data)
    return (
      <main className="access">
        <Brand />
        {!error && <Skeleton />}
        {error && (
          <>
            <p role="alert">{tr(error)}</p>
            <button className="outline" onClick={() => location.reload()}>
              {tr("Retry")}
            </button>
          </>
        )}
      </main>
    );
  return <Desk initial={data} />;
}

function Desk({ initial }: { initial: Workspace }) {
  const tr = useText();

  const [data, setData] = useState(initial);
  const { actor } = data;
  const owner = actor.role === "owner";
  const today = agencyTime(actor.zone, data.asOf).startOf("day");
  const [duration, setDuration] = useState(() =>
    window.matchMedia("(max-width: 850px)").matches ? 1 : 7,
  );
  const [start, setStart] = useState<DateTime>(() =>
    duration === 1 ? today : today.minus({ days: 2 }),
  );
  const [error, setError] = useState("");
  const [view, setView] = useState<View>(() => deskView(owner));
  const [fleetRevision, resetFleet] = useState(0);
  const [fleetState, setFleetState] = useState<FleetState | "">("");
  const [depositCurrency, setDepositCurrency] = useState("");
  function navigate(next: View) {
    setFleetState("");
    setDepositCurrency("");
    setView(next);
    setError("");
    if (next !== view)
      history.pushState(
        null,
        "",
        location.pathname + location.search + (next === "Calendar" ? "" : "#" + next.toLowerCase()),
      );
    window.scrollTo(0, 0);
  }
  const [panel, setPanel] = useState<Panel | null>(null);
  useEffect(() => {
    if (error && panel)
      document
        .querySelector<HTMLElement>("dialog[open] .command-error")
        ?.scrollIntoView({ block: "nearest" });
  }, [error, panel]);
  const local = useInspectionDrafts(actor.id, panel?.kind);
  const draftCount = local.drafts?.length ?? 0;
  const [notice, setNotice] = useState("");
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef<{ body: string; key: string; photo?: File }>({ body: "", key: "" });
  const generation = useRef(0);
  const latest = useRef(initial);
  const focus = useRef<string | undefined>(undefined);

  const refresh = useCallback(async () => {
    const seq = ++generation.current;
    try {
      const next = await read(latest.current, focus.current);
      if (seq !== generation.current) return;
      if (next.actor.id !== actor.id) return location.reload();
      latest.current = next;
      setData(next);
      setOffline(false);
    } catch (err) {
      if (seq !== generation.current) return;
      if (err instanceof RequestError && err.status === 401) {
        location.reload();
      } else setOffline(true);
    }
  }, [actor.id]);

  function open(panel: Panel | null) {
    focus.current = panel && "booking" in panel ? panel.booking.id : undefined;
    pending.current = { body: "", key: "" };
    setError("");
    setPanel(panel);
  }
  useEffect(() => {
    function followLink() {
      if (location.hash.startsWith("#invite=")) return location.reload();
      setView(deskView(owner));
      setFleetState("");
      setDepositCurrency("");
      setError("");
      if (!busy) {
        focus.current = undefined;
        setPanel(null);
      }
      window.scrollTo(0, 0);
    }
    window.addEventListener("hashchange", followLink);
    return () => window.removeEventListener("hashchange", followLink);
  }, [owner, busy]);
  const automaticRange = useRef(true);
  useEffect(() => {
    const narrow = window.matchMedia("(max-width: 850px)");
    function resize() {
      if (!automaticRange.current) return;
      const next = narrow.matches ? 1 : 7;
      setStart((day) => day.plus({ days: (duration === 7 ? 2 : 0) - (next === 7 ? 2 : 0) }));
      setDuration(next);
    }
    narrow.addEventListener("change", resize);
    return () => narrow.removeEventListener("change", resize);
  }, [duration]);
  useEffect(() => {
    const timer = window.setInterval(refresh, 20000);
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [refresh]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 3500);
    return () => clearTimeout(timer);
  }, [notice]);

  const sending = useRef(false);
  const commit: Commit = async (action, input, photo) => {
    if (sending.current) return null;
    sending.current = true;
    setBusy(true);
    setError("");
    const body = action === "account" ? crypto.randomUUID() : JSON.stringify([action, input]);
    if (pending.current.body !== body || pending.current.photo !== photo)
      pending.current = { body, key: crypto.randomUUID(), photo };
    try {
      const result = await post(action, input, pending.current.key, actor.id, photo);
      pending.current = { body: "", key: "" };
      if (action === "vehicles") {
        setFleetState("");
        resetFleet((n) => n + 1);
      }
      await refresh();
      return result;
    } catch (err) {
      setError(feedback(err));
      await refresh();
      return null;
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };
  function done(message: string, date?: string) {
    open(null);
    setNotice(message);
    if (date) {
      const day = localTime(date, actor.zone).startOf("day");
      if (+day < +start || +day >= +start.plus({ days: duration }))
        setStart(day.minus({ days: duration === 7 ? 2 : 0 }));
    }
  }
  async function logout() {
    try {
      await post("logout");
      location.reload();
    } catch (err) {
      setError(feedback(err));
    }
  }
  const operations = { commit, done, busy };
  const views = { data, open };
  const selected =
    panel && "booking" in panel
      ? (data.bookings.find((b) => b.id === panel.booking.id) ??
        (data.focused?.id === panel.booking.id ? data.focused : panel.booking))
      : undefined;
  const alerts = draftCount + daily(data).attention;
  const initials = actor.name
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0])
    .join("")
    .toUpperCase();
  const add =
    view === "Team" ? "invite" : view === "Fleet" || !data.vehicles.length ? "addCar" : "new";

  return (
    <>
      <button className="skip-content" onClick={() => document.querySelector("main")?.focus()}>
        {tr("Skip to content")}
      </button>
      <header className="top">
        <div className="wrap bar-inner">
          <Brand />
          <nav>
            {(Object.keys(navigation) as View[])
              .filter((key) => owner || key !== "Team")
              .map((key) => {
                const Icon = navigation[key];
                return (
                  <button
                    key={key}
                    aria-current={key === view ? "page" : undefined}
                    onClick={() => {
                      navigate(key);
                    }}
                  >
                    <Icon />
                    {tr(key)}
                  </button>
                );
              })}
          </nav>
          <div className="right">
            <PreferencesBar />
            <button
              className="icon"
              aria-label={tr("Search bookings")}
              onClick={() => open({ kind: "search" })}
            >
              <Search />
            </button>
            <button
              className="icon bell"
              aria-label={tr("Overview, ") + alerts + tr(" items need attention")}
              onClick={() => {
                navigate("Overview");
                if (alerts)
                  requestAnimationFrame(() =>
                    document.getElementById("attention")?.scrollIntoView({ block: "center" }),
                  );
              }}
            >
              <Bell />
              {alerts > 0 && <i />}
            </button>
            <button className="account" onClick={() => open({ kind: "account" })}>
              <span className="visually-hidden">{tr("Account and agency")} </span>
              <span className="avatar">{initials}</span>
              <span className="account-name">{actor.company}</span>
              <ChevronDown />
            </button>
          </div>
        </div>
      </header>
      <main tabIndex={-1} className="wrap page" key={view}>
        {offline && (
          <p role="alert" className="error">
            {tr("Connection interrupted. The schedule may be out of date.")}{" "}
            <button className="link" onClick={refresh}>
              {tr("Refresh")}
            </button>
          </p>
        )}
        <div className="heading">
          <div>
            <h1>{view === "Calendar" ? tr("Fleet calendar") : tr(view)}</h1>
            {view === "Calendar" && <Legend />}
            {view === "Overview" && (
              <small className="desk-date">
                {today.setLocale(tr.locale).toFormat("cccc, d LLLL yyyy")} ·{" "}
                {agencyTime(actor.zone, data.asOf).setLocale(tr.locale).toFormat("HH:mm")}{" "}
                {actor.zone.split("/").at(-1)?.replaceAll("_", " ")}
              </small>
            )}
          </div>
          {view !== "Deposits" &&
            (add !== "addCar" || (owner && (view === "Fleet" || view === "Bookings"))) && (
              <button
                className="primary"
                onClick={() =>
                  open(
                    add === "new" && view === "Calendar"
                      ? {
                          kind: "new",
                          date: start.plus({ days: duration === 7 ? 2 : 0 }).toISODate()!,
                        }
                      : { kind: add },
                  )
                }
              >
                {view === "Team" ? <UserPlus /> : <Plus />}
                {tr(titles[add])}
              </button>
            )}
        </div>
        {error && !panel && (
          <p role="alert" className="error">
            {tr(error)}
          </p>
        )}
        {view === "Overview" && (
          <Overview
            {...views}
            draftCount={draftCount}
            fleet={(state) => {
              navigate("Fleet");
              setFleetState(state);
            }}
            deposits={(code) => {
              navigate("Deposits");
              setDepositCurrency(code);
            }}
          />
        )}
        {view === "Calendar" && (
          <Calendar
            key={fleetRevision}
            {...views}
            duration={duration}
            setDuration={(next) => {
              automaticRange.current = false;
              setDuration(next);
            }}
            start={start}
            setStart={setStart}
          />
        )}
        {view === "Bookings" && <Bookings full {...views} />}
        {view === "Fleet" && <Fleet key={fleetRevision} {...views} initialState={fleetState} />}
        {view === "Deposits" && <Deposits {...views} initialCurrency={depositCurrency} />}
        {view === "Team" && <Team {...views} {...operations} />}
      </main>
      {notice && (
        <div className="toast" role="status">
          <CircleCheck aria-hidden />
          {notice}
        </div>
      )}
      {panel && (
        <Modal
          key={panel.kind}
          close={() => {
            if (panel.kind === "inspect") void refresh();
            open(null);
          }}
          busy={busy}
          title={
            panel.kind === "details"
              ? tr("Booking #") + panel.booking.reference
              : tr(titles[panel.kind])
          }
        >
          {(panel.kind === "new" || panel.kind === "edit") && (
            <BookingForm panel={panel} data={data} {...operations} />
          )}
          {panel.kind === "manifest" && <Manifest {...views} date={panel.date} mode={panel.mode} />}
          {panel.kind === "extend" && <Extension b={panel.booking} data={data} {...operations} />}
          {panel.kind === "inspect" && (
            <InspectionPanel b={panel.booking} {...views} {...operations} />
          )}
          {panel.kind === "compare" && (
            <Comparison
              previous={panel.booking.previous}
              photos={panel.booking.photos}
              inspections={panel.booking.inspections}
              zone={actor.zone}
            />
          )}
          {panel.kind === "share" && <Sharing b={selected!} {...views} {...operations} />}
          {panel.kind === "ledger" && <Payments b={selected!} {...views} {...operations} />}
          {panel.kind === "details" && <BookingDetail b={panel.booking} {...views} {...operations} />}
          {panel.kind === "car" && (
            <VehicleDetail
              vehicle={data.vehicles.find((v) => v.id === panel.vehicle.id) ?? panel.vehicle}
              {...views}
              {...operations}
            />
          )}
          {panel.kind === "editPhoto" && <VehiclePhotoForm vehicle={panel.vehicle} {...operations} />}
          {panel.kind === "addCar" && <VehiclePhotoForm {...operations} />}
          {panel.kind === "invite" && <Invite {...operations} />}
          {panel.kind === "search" && <Bookings {...views} />}
          {panel.kind === "activity" && owner && <ActivityFeed data={data} />}
          {panel.kind === "settings" && owner && <AgencySettings {...views} {...operations} />}
          {panel.kind === "transfer" && owner && <Transfers {...views} {...operations} />}
          {panel.kind === "drafts" && <InspectionDrafts local={local} {...views} />}
          {panel.kind === "security" && actor.hasPassword && (
            <Security actor={actor} {...operations} />
          )}
          {panel.kind === "account" && (
            <div className="stack">
              <h3>{actor.name}</h3>
              <p>
                {actor.company} · {owner ? tr("Owner") : tr("Employee")}
                <small>{actor.zone}</small>
              </p>
              {actor.demo && (
                <p>
                  {tr(
                    "Demo workspace with sample data. Sign out to create your own agency or sign in.",
                  )}
                </p>
              )}
              <button className="outline" onClick={() => open({ kind: "drafts" })}>
                <Camera />
                {tr("Inspection drafts")}
                {draftCount ? " (" + draftCount + ")" : ""}
              </button>
              {draftCount > 0 && (
                <small>
                  {tr(
                    "Signing out keeps these drafts in this browser. Remove local copies before leaving a shared device.",
                  )}
                </small>
              )}
              {actor.hasPassword && (
                <button className="outline" onClick={() => open({ kind: "security" })}>
                  <ShieldCheck />
                  {tr("Password and recovery")}
                </button>
              )}
              {owner && (
                <a className="outline desk-site-link" href="/app/vitrine">
                  {tr("Agency website")}
                </a>
              )}
              <Link prefetch={false} className="outline desk-site-link" href="/">
                {tr("Rove homepage")}
              </Link>
              <button className="outline" onClick={logout}>
                <LogOut />
                {tr("Sign out")}
              </button>
            </div>
          )}
          {error && (
            <p role="alert" className="error command-error">
              {tr(error)}
            </p>
          )}
        </Modal>
      )}
    </>
  );
}
