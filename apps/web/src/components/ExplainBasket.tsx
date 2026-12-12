"use client";

import { PipLoader } from "@/components/PipLoader";
import { useState } from "react";

/** Button that asks Claude for a short summary of the basket, from on-chain data only. */
export function ExplainBasket({ address }: { address: string }) {
  const [state, setState] = useState<{ busy: boolean; text?: string; error?: string }>({ busy: false });

  async function explain() {
    setState({ busy: true });
    try {
      const res = await fetch("/api/explain", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ address }),
      });
      const d = (await res.json()) as { ok: boolean; text?: string; message?: string };
      setState(d.ok ? { busy: false, text: d.text } : { busy: false, error: d.message });
    } catch {
      setState({ busy: false, error: "The explanation didn't come through. Try again shortly." });
    }
  }

  if (state.text)
    return (
      <div className="max-w-[70ch] rounded-xl border border-line bg-tint p-4 text-sm leading-relaxed">
        <p>{state.text}</p>
        <p className="mt-2 text-xs text-muted">Written by Claude from the basket&apos;s on-chain data. Not advice.</p>
      </div>
    );
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        onClick={explain}
        disabled={state.busy}
        className="rounded-lg border border-line px-3 py-1.5 text-sm font-medium hover:border-accent disabled:opacity-60"
      >
        {state.busy ? "Explaining…" : "Explain this basket"}
      </button>
      {state.busy && <PipLoader inline mood="thinking" size={26} label="Claude is reading the basket's on-chain data…" />}
      {state.error && <span className="text-sm text-warn">{state.error}</span>}
    </div>
  );
}
