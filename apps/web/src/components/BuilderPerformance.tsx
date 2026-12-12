"use client";

import { useMemo, useState } from "react";
import type { StockHistoryJson } from "@/lib/api";
import { pct } from "@/lib/format";
import { StockLogo } from "@/components/StockLogo";

/** Holdings as token amounts per unit, keyed by lowercase token address. */
export type Holdings = Map<string, number>;

interface Series {
  t: number[];
  v: number[];
}

/** Value of fixed holdings at each point of the shared grid, from the first point where every price is known. */
export function valueSeries(hist: StockHistoryJson, holdings: Holdings): Series | undefined {
  const cols = hist.stocks.filter((s) => holdings.has(s.token.toLowerCase()));
  if (cols.length === 0 || cols.length < holdings.size) return undefined;
  const n = cols[0]!.prices.length;
  const t: number[] = [];
  const v: number[] = [];
  for (let j = 0; j < n; j++) {
    let sum = 0;
    let ok = true;
    for (const c of cols) {
      const p = c.prices[j];
      if (p == null) {
        ok = false;
        break;
      }
      sum += holdings.get(c.token.toLowerCase())! * p;
    }
    if (!ok) continue;
    t.push(hist.from + j * hist.step);
    v.push(sum);
  }
  return v.length >= 8 ? { t, v } : undefined;
}

export interface Stats {
  ret: number;
  drawdown: number;
  vol?: number;
  best?: number;
  worst?: number;
}

/** Return, deepest fall from a peak, annualised volatility of trading days, and the best and worst day. */
export function statsOf(s: Series): Stats {
  const { v } = s;
  let peak = v[0]!;
  let drawdown = 0;
  for (const x of v) {
    peak = Math.max(peak, x);
    drawdown = Math.min(drawdown, x / peak - 1);
  }
  const days: number[] = [];
  for (let j = 4; j < v.length; j += 4) {
    const r = v[j]! / v[j - 4]! - 1;
    if (Math.abs(r) > 1e-9) days.push(r); // skip weekends and holidays, when feeds don't move
  }
  let vol: number | undefined;
  if (days.length >= 5) {
    const m = days.reduce((a, b) => a + b, 0) / days.length;
    const sd = Math.sqrt(days.reduce((a, b) => a + (b - m) ** 2, 0) / (days.length - 1));
    vol = sd * Math.sqrt(252);
  }
  return {
    ret: v[v.length - 1]! / v[0]! - 1,
    drawdown,
    vol,
    best: days.length ? Math.max(...days) : undefined,
    worst: days.length ? Math.min(...days) : undefined,
  };
}

/** Tiny 30-day price line for a stock card. */
export function Sparkline({ prices }: { prices: (number | null)[] }) {
  const pts = prices.map((p, i) => [i, p] as const).filter((x): x is readonly [number, number] => x[1] != null);
  if (pts.length < 4) return null;
  const vs = pts.map((p) => p[1]);
  const min = Math.min(...vs);
  const span = Math.max(...vs) - min || 1;
  const n = prices.length - 1;
  const d = pts.map(([i, p], k) => `${k ? "L" : "M"}${((i / n) * 100).toFixed(1)} ${(22 - ((p - min) / span) * 20).toFixed(1)}`).join(" ");
  const up = vs[vs.length - 1]! >= vs[0]!;
  return (
    <svg viewBox="0 0 100 24" preserveAspectRatio="none" className="mt-2 h-7 w-full" aria-hidden>
      <path d={d} fill="none" stroke={up ? "var(--good)" : "var(--bad)"} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

const W = 600;
const H = 180;
const day = (t: number) =>
  new Date(t * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** The basket being built, valued over the last 30 days at its current holdings, against bMAG7. */
export function BuilderPerformance({
  hist,
  holdings,
  benchmark,
  benchmarkLabel = "bMAG7",
  labels,
  title,
}: {
  hist: StockHistoryJson;
  holdings: Holdings;
  benchmark?: Holdings;
  benchmarkLabel?: string;
  /** When given, shows how much each holding added or took away. Keyed by lowercase token. */
  labels?: Map<string, { symbol: string; icon?: string }>;
  title?: string;
}) {
  const [hover, setHover] = useState<number | undefined>();
  const mine = useMemo(() => valueSeries(hist, holdings), [hist, holdings]);
  const bench = useMemo(() => (benchmark ? valueSeries(hist, benchmark) : undefined), [hist, benchmark]);

  if (!mine) {
    return (
      <div className="rounded-xl border border-line bg-surface p-5 text-sm">
        <h2 className="font-semibold">Last 30 days</h2>
        <p className="mt-2 text-muted">
          {holdings.size === 0
            ? "Add stocks to see how this basket would have done, next to bMAG7."
            : "Not enough price history for these stocks yet."}
        </p>
      </div>
    );
  }

  // Align the benchmark to the basket's start, and index both to 100.
  const start = mine.t[0]!;
  const b = bench ? { t: bench.t.filter((t) => t >= start), v: bench.v.filter((_, i) => bench.t[i]! >= start) } : undefined;
  const norm = (s: Series) => s.v.map((x) => (x / s.v[0]!) * 100);
  const a = norm(mine);
  const bn = b && b.v.length ? norm(b) : undefined;
  const all = [...a, ...(bn ?? [])];
  const min = Math.min(...all);
  const max = Math.max(...all);
  const span = max - min || 1;
  const t0 = mine.t[0]!;
  const t1 = mine.t[mine.t.length - 1]!;
  const x = (t: number) => ((t - t0) / (t1 - t0 || 1)) * W;
  const y = (v: number) => 8 + (1 - (v - min) / span) * (H - 16);
  const path = (ts: number[], vs: number[]) => vs.map((v, i) => `${i ? "L" : "M"}${x(ts[i]!).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  const sMine = statsOf(mine);
  const sBench = b && b.v.length >= 8 ? statsOf(b) : undefined;
  const hi = hover ?? a.length - 1;
  const hb = bn && b ? b.t.findIndex((t) => t === mine.t[hi]) : -1;

  function move(e: React.PointerEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    setHover(Math.round(f * (a.length - 1)));
  }

  return (
    <div className="rounded-xl border border-line bg-surface p-5">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-semibold">{title ?? `Last ${Math.round((t1 - t0) / 86400)} days`}</h2>
        <span className="text-xs text-muted">{day(mine.t[hi]!)}</span>
      </div>
      <div className="mt-1 flex flex-wrap gap-x-4 text-sm">
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded bg-accent" />
          Yours <span className={`num font-medium ${a[hi]! >= 100 ? "text-good" : "text-bad"}`}>{pct(a[hi]! / 100 - 1)}</span>
        </span>
        {bn && hb >= 0 && (
          <span className="flex items-center gap-1.5 text-muted">
            <span className="h-0.5 w-4 rounded bg-muted" />
            {benchmarkLabel} <span className="num">{pct(bn[hb]! / 100 - 1)}</span>
          </span>
        )}
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="mt-3 h-40 w-full touch-none"
        onPointerMove={move}
        onPointerLeave={() => setHover(undefined)}
        role="img"
        aria-label={`Your basket ${pct(sMine.ret)} over the period${sBench ? `, ${benchmarkLabel} ${pct(sBench.ret)}` : ""}`}
      >
        <line x1="0" x2={W} y1={y(100)} y2={y(100)} stroke="var(--line)" strokeDasharray="4 4" />
        {bn && b && <path d={path(b.t, bn)} fill="none" stroke="var(--muted)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />}
        <path d={path(mine.t, a)} fill="none" stroke="var(--accent)" strokeWidth="2.25" vectorEffect="non-scaling-stroke" />
        {hover !== undefined && (
          <line x1={x(mine.t[hi]!)} x2={x(mine.t[hi]!)} y1="0" y2={H} stroke="var(--muted)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        )}
        <circle cx={x(mine.t[hi]!)} cy={y(a[hi]!)} r="4" fill="var(--accent)" />
      </svg>
      <div className="mt-1 flex justify-between text-xs text-muted">
        <span>{day(t0)}</span>
        <span>Today</span>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <Stat label="Return" mine={sMine.ret} bench={sBench?.ret} />
        <Stat label="Deepest fall" mine={sMine.drawdown} bench={sBench?.drawdown} lowerIsWorse />
        <Stat label="Volatility, yearly" mine={sMine.vol} bench={sBench?.vol} plain />
        <Stat label="Worst day" mine={sMine.worst} bench={sBench?.worst} lowerIsWorse />
      </dl>
      {labels && <Contributions hist={hist} holdings={holdings} start={start} labels={labels} />}
      <p className="mt-3 text-xs text-muted">
        Chainlink prices every 6 hours, valued at the holdings above. Past moves don&apos;t predict future ones.
      </p>
    </div>
  );
}

/** How many percentage points each holding added to or took from the return since `start`. */
function Contributions({
  hist,
  holdings,
  start,
  labels,
}: {
  hist: StockHistoryJson;
  holdings: Holdings;
  start: number;
  labels: Map<string, { symbol: string; icon?: string }>;
}) {
  const j0 = Math.round((start - hist.from) / hist.step);
  const cols = hist.stocks.filter((s) => holdings.has(s.token.toLowerCase()));
  const v0 = cols.reduce((a, c) => a + holdings.get(c.token.toLowerCase())! * (c.prices[j0] ?? 0), 0);
  if (!v0) return null;
  const items = cols
    .map((c) => {
      const amt = holdings.get(c.token.toLowerCase())!;
      const p0 = c.prices[j0] ?? 0;
      const p1 = c.prices[c.prices.length - 1] ?? p0;
      return { key: c.token.toLowerCase(), c: (amt * (p1 - p0)) / v0 };
    })
    .sort((a, b) => b.c - a.c);
  const max = Math.max(...items.map((i) => Math.abs(i.c))) || 1;
  return (
    <div className="mt-4">
      <h3 className="text-sm font-medium">What moved it</h3>
      <ul className="mt-2 space-y-1.5 text-xs">
        {items.map((i) => {
          const l = labels.get(i.key);
          return (
            <li key={i.key} className="grid grid-cols-[72px_1fr_56px] items-center gap-2">
              <span className="flex items-center gap-1.5">
                <StockLogo src={l?.icon} symbol={l?.symbol ?? "?"} size={16} />
                {(l?.symbol ?? "").replace(/c$/, "")}
              </span>
              <span className="relative h-2 rounded bg-tint">
                <span
                  className={`absolute top-0 h-2 rounded ${i.c >= 0 ? "left-1/2 bg-good" : "right-1/2 bg-bad"}`}
                  style={{ width: `${(Math.abs(i.c) / max) * 50}%` }}
                />
              </span>
              <span className={`num text-right ${i.c >= 0 ? "text-good" : "text-bad"}`}>{pct(i.c)}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Stat({
  label,
  mine,
  bench,
  plain,
  lowerIsWorse,
}: {
  label: string;
  mine?: number;
  bench?: number;
  plain?: boolean;
  lowerIsWorse?: boolean;
}) {
  const fmt = (v?: number) => (v === undefined ? "–" : plain ? `${(v * 100).toFixed(0)}%` : pct(v));
  const tone = plain || mine === undefined ? "" : mine >= 0 && !lowerIsWorse ? "text-good" : mine < 0 ? "text-bad" : "";
  return (
    <div className="rounded-lg bg-tint px-3 py-2">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={`num font-semibold ${tone}`}>{fmt(mine)}</dd>
      {bench !== undefined && <dd className="num text-xs text-muted">bMAG7 {fmt(bench)}</dd>}
    </div>
  );
}
