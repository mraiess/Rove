"use client";
import { useText, PreferencesBar } from "@/components/appearance";

import Link from "next/link";
export default function Missing() {
  const tr = useText();

  return (
    <main className="access">
      <PreferencesBar />
      <div className="access-box">
        <h1>{tr("Vitrine indisponible")}</h1>
        <p>{tr("Vérifiez l’adresse auprès de l’agence.")}</p>
        <Link className="link" href="/">
          {tr("Découvrir Rove")}
        </Link>
      </div>
    </main>
  );
}
