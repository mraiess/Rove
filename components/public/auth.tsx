"use client";
import { useText } from "@/components/appearance";

import { useSyncExternalStore } from "react";
import { Access } from "../access";
const subscribe = () => () => {};
export function PublicAccess({ start }: { start: "register" | "login" }) {
  const tr = useText();

  const ready = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  return (
    <div className="public-access">
      {ready ? (
        <Access
          start={start}
          invite=""
          local={false}
          enter={async () => {
            location.replace("/app");
          }}
        />
      ) : (
        <main className="access" aria-busy>
          {tr("Ouverture…")}
        </main>
      )}
    </div>
  );
}
