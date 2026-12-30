"use client";
import { PreferencesBar, useText } from "./appearance";
import { Brand } from "./identity";
import Link from "next/link";

export function Skeleton() {
  const tr = useText();
  return (
    <div className="route-skeleton" role="status">
      <span className="visually-hidden">{tr("Loading…")}</span>
      <i />
      <i />
      <i />
    </div>
  );
}

export function RoadEnd({ retry }: { retry?: () => void }) {
  const tr = useText();
  return (
    <main className="access">
      <PreferencesBar />
      <section className="access-box road-end">
        <Brand />
        <span className="journey-line" aria-hidden />
        <h1>{retry ? tr("This page could not load") : tr("404 · Page not found")}</h1>
        <p>
          {retry
            ? tr("Try opening this page again.")
            : tr("This address is incorrect or the page is no longer available.")}
        </p>
        {retry && (
          <button className="primary" onClick={retry}>
            {tr("Retry")}
          </button>
        )}
        <Link className={retry ? "link" : "primary"} href="/">
          {tr("Rove homepage")}
        </Link>
      </section>
    </main>
  );
}
