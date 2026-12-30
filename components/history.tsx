import { useText } from "@/components/appearance";
import { useEffect, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, History } from "lucide-react";
import { feedback, pastBookings } from "@/lib/client";
import type { HistoryPage } from "@/lib/types";
import { BookingRow } from "./common";
import type { ViewProps } from "./operations";

type Props = ViewProps & {
  query: string;
  status?: string;
  currency?: string;
  priced?: boolean;
  enabled?: boolean;
  children: ReactNode;
};

// Searching includes earlier results without switching tabs. When browsing
// unfiltered history, replace the current list so only one page is on screen.
export function WithHistory({ children, enabled = true, ...props }: Props) {
  const tr = useText();

  const { data, query, status = "", currency = "" } = props;
  const [browse, setBrowse] = useState(false);
  const before = data.historyBefore;
  if (!enabled || !before || !["", "returned", "cancelled", "expired"].includes(status)) return children;
  const search = !!(query.trim() || status || currency);
  return (
    <div className="records">
      {!search && (
        <div className="record-heading">
          <h3>{browse ? tr("Earlier bookings") : tr("Current and recent")}</h3>
          <button className="outline" onClick={() => setBrowse(!browse)}>
            {browse ? <ChevronLeft /> : <History />}
            {browse ? tr("Current and recent") : tr("Earlier bookings")}
          </button>
        </div>
      )}
      {(!browse || search) && children}
      {search && <h3>{tr("Earlier bookings")}</h3>}
      {(browse || search) && (
        <Pages
          key={JSON.stringify([before, query.trim(), status, currency])}
          {...props}
          before={before}
          query={query.trim()}
        />
      )}
    </div>
  );
}

type PageProps = Omit<Props, "children"> & { before: string };
function Pages({ before, ...props }: PageProps) {
  const [pages, setPages] = useState([before]);
  const [retry, setRetry] = useState(0);
  const cursor = pages[pages.length - 1];
  const { data } = props;
  return (
    <Results
      key={JSON.stringify([cursor, retry, data.version])}
      {...props}
      before={cursor}
      page={pages.length}
      back={() => setPages(pages.slice(0, -1))}
      next={(value) => setPages([...pages, value])}
      retry={() => setRetry(retry + 1)}
    />
  );
}

function Results({
  data,
  open,
  before,
  query,
  status,
  priced,
  currency,
  page,
  back,
  next,
  retry,
}: PageProps & {
  page: number;
  back: () => void;
  next: (cursor: string) => void;
  retry: () => void;
}) {
  const tr = useText();

  const [result, setResult] = useState<HistoryPage>();
  const [error, setError] = useState("");
  const actor = data.actor.id;
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const timer = window.setTimeout(
      () => {
        pastBookings(actor, { before, query, status, priced, currency }, signal)
          .then((rows) => {
            if (!signal.aborted) setResult(rows);
          })
          .catch((err) => {
            if (!signal.aborted) setError(feedback(err));
          });
      },
      query ? 220 : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [actor, before, query, status, priced, currency]);
  if (error)
    return (
      <p className="error" role="alert">
        {tr(error)}{" "}
        <button className="link" onClick={retry}>
          {tr("Retry history")}
        </button>
      </p>
    );
  if (!result) return <small role="status">{tr("Checking earlier bookings…")}</small>;
  const cursor = result.before;
  return (
    <>
      {page > 1 || cursor ? (
        <div className="record-pages">
          <button
            className="outline"
            aria-label={tr("Previous page")}
            disabled={page === 1}
            onClick={back}
          >
            <ChevronLeft />
          </button>
          <small role="status">
            {tr("Page")} {page} · {result.bookings.length}{" "}
            {result.bookings.length === 1 ? tr("result") : tr("results")}
          </small>
          <button
            className="outline"
            aria-label={tr("Next page")}
            disabled={!cursor}
            onClick={() => cursor && next(cursor)}
          >
            <ChevronRight />
          </button>
        </div>
      ) : result.bookings.length === 0 ? (
        <small role="status">{tr("No earlier bookings match these filters.")}</small>
      ) : (
        <span role="status" className="visually-hidden">
          {result.bookings.length} {tr("earlier results")}
        </span>
      )}
      {result.bookings.length > 0 && (
        <div className="list">
          {result.bookings.map((b) => (
            <BookingRow
              key={b.id}
              booking={b}
              zone={data.actor.zone}
              vehicle={data.vehicles.find((v) => v.id === b.vehicleId)!}
              open={() => open({ kind: priced ? "ledger" : "details", booking: b })}
            />
          ))}
        </div>
      )}
    </>
  );
}
