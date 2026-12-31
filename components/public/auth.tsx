"use client";
import { Skeleton } from "@/components/journey";

import { useSyncExternalStore } from "react";
import { Access } from "../access";
const subscribe = () => () => {};
export function PublicAccess({ start }: { start: "register" | "login" }) {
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
          <Skeleton />
        </main>
      )}
    </div>
  );
}
