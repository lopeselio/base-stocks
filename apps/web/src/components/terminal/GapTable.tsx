"use client";

import { useEffect, useMemo, useState } from "react";
import { StockLogo } from "@/components/StockLogo";
import { ago, compactUsd, pct, usd } from "@/lib/format";
import { session } from "@/lib/session";
import type { GapRow } from "@/lib/terminal";

const SIZES = [100, 1_000, 10_000, 50_000];
const sizeLabel = (n: number) => (n >= 1000 ? `$${n / 1000}K` : `$${n}`);
type Side = "all" | "below" | "above";

/** Why a gap can or can't be taken at face value. */
function statusOf(r: GapRow, open: boolean, thinUsd: number) {
  if (r.liquidityUsd < thinUsd) return { label: "Thin pool", tone: "warn", hint: "Under $25K in the pool: the gap says more about the pool than the stock." } as const;
  if (!open) return { label: "NAV frozen", tone: "muted", hint: "The market is closed, so NAV is the last close. The pool is pricing what happens next." } as const;
  if (r.navStale) return { label: "Stale NAV", tone: "warn", hint: "The market is open but this feed hasn't updated recently." } as const;
  return { label: "Live", tone: "good", hint: "Market open and NAV fresh: the gap is a real price difference." } as const;
}

export function GapTable({
  rows,
  icons,
  thinUsd,
  at,
}: {
  rows: GapRow[];
  icons: Record<string, string>;
  thinUsd: number;
  at: number;
}) {
  const [size, setSize] = useState(1_000);
  const [side, setSide] = useState<Side>("all");
  const [showThin, setShowThin] = useState(false);
  const [open, setOpen] = useState<boolean | null>(null);
  useEffect(() => setOpen(session().open), []);

  const thinCount = rows.filter((r) => r.liquidityUsd < thinUsd).length;
  const visible = useMemo(
    () =>
      rows
        .filter((r) => showThin || r.liquidityUsd >= thinUsd)
        .filter((r) => (side === "below" ? r.gap < 0 : side === "above" ? r.gap > 0 : true))
        .sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap)),
    [rows, side, showThin, thinUsd],
  );
  // One scale for every bar, so lengths compare across rows: the widest gap fills its half, but a calm market
  // (every gap under ±0.25%) isn't blown up to look dramatic.
  const scale = Math.max(0.0025, ...visible.map((r) => Math.abs(r.gap)));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            label="Show"
            value={side}
            onChange={setSide}
            options={[
              { value: "all", label: "All" },
              { value: "below", label: "Below NAV" },
              { value: "above", label: "Above NAV" },
            ]}
          />
          {thinCount > 0 && (
            <label className="flex cursor-pointer items-center gap-2 px-2 text-sm text-muted">
              <input type="checkbox" checked={showThin} onChange={(e) => setShowThin(e.target.checked)} />
              Thin pools ({thinCount})
            </label>
          )}
        </div>
        <Segmented
          label="Trade size"
          value={size}
          onChange={setSize}
          options={SIZES.map((s) => ({ value: s, label: sizeLabel(s) }))}
        />
      </div>

      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="w-full min-w-[920px] text-sm">
          <thead className="text-left text-xs text-muted">
            <tr className="border-b border-line">
              <th className="px-4 py-3 font-medium">Stock</th>
              <th className="px-4 py-3 text-right font-medium">NAV</th>
              <th className="px-4 py-3 text-right font-medium" title="Aerodrome pool, 30-minute TWAP">
                Pool
              </th>
              <th className="px-4 py-3 font-medium">
                <span className="flex w-[232px] justify-between pr-[76px]">
                  <span>Below NAV</span>
                  <span>Above</span>
                </span>
              </th>
              <th className="px-4 py-3 text-right font-medium" title="Average price after the pool fee and price impact, against NAV">
                Buy {sizeLabel(size)}
              </th>
              <th className="px-4 py-3 text-right font-medium" title="Average price after the pool fee and price impact, against NAV">
                Sell {sizeLabel(size)}
              </th>
              <th className="px-4 py-3 text-right font-medium">Pool depth</th>
              <th className="px-4 py-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => {
              const q = r.quotes.find((x) => x.size === size);
              const buyVsNav = q?.buy !== undefined ? q.buy / r.nav - 1 : undefined;
              const sellVsNav = q?.sell !== undefined ? q.sell / r.nav - 1 : undefined;
              const st = open === null ? undefined : statusOf(r, open, thinUsd);
              return (
                <tr key={r.token} className="border-b border-line last:border-0 hover:bg-tint/60">
                  <td className="px-4 py-3">
                    <a
                      href={`https://basescan.org/address/${r.pool}`}
                      className="flex items-center gap-2.5 font-medium hover:text-accent-ink"
                      title="Pool on Basescan"
                    >
                      <StockLogo src={icons[r.token.toLowerCase()]} symbol={r.symbol} size={22} />
                      {r.symbol.replace(/c$/, "")}
                    </a>
                  </td>
                  <td className="num px-4 py-3 text-right">
                    {usd(r.nav)}
                    <div className="text-[11px] text-muted">{ago(r.navUpdatedAt, at)}</div>
                  </td>
                  <td className="num px-4 py-3 text-right">{usd(r.market)}</td>
                  <td className="px-4 py-3">
                    <GapBar gap={r.gap} scale={scale} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <VsNav price={q?.buy} vs={buyVsNav} goodWhen="below" />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <VsNav price={q?.sell} vs={sellVsNav} goodWhen="above" />
                  </td>
                  <td className="num px-4 py-3 text-right">{compactUsd(r.liquidityUsd)}</td>
                  <td className="px-4 py-3">
                    {st && (
                      <span
                        title={st.hint}
                        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs ${
                          st.tone === "good"
                            ? "border-good/40 text-good"
                            : st.tone === "warn"
                              ? "border-warn/40 text-warn"
                              : "border-line text-muted"
                        }`}
                      >
                        <span
                          className={`size-1.5 rounded-full ${st.tone === "good" ? "bg-good" : st.tone === "warn" ? "bg-warn" : "bg-muted"}`}
                        />
                        {st.label}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
            {visible.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-muted">
                  No stock trades {side === "below" ? "below" : "above"} its NAV right now. Try All, or include thin
                  pools.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** A bar from a centre line at NAV: left and Base blue below NAV, right and amber above it. */
function GapBar({ gap, scale }: { gap: number; scale: number }) {
  const w = Math.min(50, (Math.abs(gap) / scale) * 50);
  const below = gap < 0;
  return (
    <div className="flex items-center gap-3">
      <div className="relative h-5 w-[144px]" aria-hidden>
        <div className="absolute inset-y-0 left-1/2 w-px bg-line" />
        <div
          className={`absolute top-1/2 h-2 -translate-y-1/2 ${below ? "rounded-l-full bg-accent" : "rounded-r-full bg-warn"}`}
          style={below ? { right: "50%", width: `${w}%` } : { left: "50%", width: `${w}%` }}
        />
      </div>
      <span className={`num w-16 text-right ${below ? "text-accent-ink" : "text-warn"}`}>{pct(gap)}</span>
    </div>
  );
}

/** An average fill price and how it compares with NAV, green when it beats NAV. */
function VsNav({ price, vs, goodWhen }: { price?: number; vs?: number; goodWhen: "below" | "above" }) {
  if (price === undefined || vs === undefined)
    return <span className="text-xs text-muted" title="The pool can't fill this size">Too large</span>;
  const beats = goodWhen === "below" ? vs < 0 : vs > 0;
  return (
    <span className="num">
      {usd(price)}
      <span className={`block text-[11px] ${beats ? "text-good" : "text-muted"}`}>
        {pct(vs)} vs NAV
      </span>
    </span>
  );
}

function Segmented<T extends string | number>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-lg border border-line bg-surface p-0.5">
      {options.map((o) => (
        <button
          key={String(o.value)}
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={`rounded-md px-3 py-1.5 text-sm transition-colors ${
            o.value === value ? "bg-ink text-bg" : "text-muted hover:text-ink"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
