"use client";

import { useEffect, useState } from "react";
import { session, until } from "@/lib/session";

/** Whether the US market is open, and how long until that changes. Ticks every 20 seconds. */
export function SessionClock() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 20_000);
    return () => clearInterval(id);
  }, []);
  if (now === null) return <span className="h-8 w-64 rounded-full bg-tint" aria-hidden />;
  const s = session(now);
  const closed =
    s.reason === "weekend" ? "Weekend" : s.reason === "holiday" ? "US market holiday" : "US market closed";
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm ${
        s.open ? "border-good/40 text-ink" : "border-line text-ink"
      }`}
    >
      <span className={`relative size-2 rounded-full ${s.open ? "bg-good" : "bg-muted"}`}>
        {s.open && <span className="absolute inset-0 animate-ping rounded-full bg-good/60 motion-reduce:hidden" />}
      </span>
      {s.open ? (
        <>
          US market open <span className="text-muted">· closes in {until(s.next, now)}</span>
        </>
      ) : (
        <>
          {closed} <span className="text-muted">· NAV frozen · opens in {until(s.next, now)}</span>
        </>
      )}
    </span>
  );
}
