import type { HistoryJson } from "@/lib/api";
import { pct, usd } from "@/lib/format";

/** 30-day value of one unit at today's share counts, from Chainlink round history. Server-rendered SVG. */
export function HistoryChart({ h }: { h: HistoryJson }) {
  const pts = h.points;
  if (pts.length < 3) return null;
  const W = 720;
  const H = 200;
  const pad = 8;
  const vs = pts.map((p) => p.value);
  const min = Math.min(...vs);
  const max = Math.max(...vs);
  const span = max - min || 1;
  const t0 = pts[0]!.t;
  const t1 = pts[pts.length - 1]!.t;
  const x = (t: number) => pad + ((t - t0) / (t1 - t0)) * (W - 2 * pad);
  const y = (v: number) => pad + (1 - (v - min) / span) * (H - 2 * pad);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)} ${y(p.value).toFixed(1)}`).join(" ");
  const area = `${line} L${x(t1).toFixed(1)} ${H} L${x(t0).toFixed(1)} ${H} Z`;
  const first = pts[0]!.value;
  const last = pts[pts.length - 1]!.value;
  const up = last >= first;
  const day = (t: number) => new Date(t * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  const days = Math.round((t1 - t0) / 86400);

  return (
    <div className="rounded-xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-medium">Value of one unit, last {days} days</p>
        <p className="num text-sm">
          {usd(first)} → {usd(last)}{" "}
          <span className={up ? "text-good" : "text-bad"}>{pct(last / first - 1)}</span>
        </p>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-4 h-44 w-full" preserveAspectRatio="none" role="img" aria-label={`Value from ${usd(first)} to ${usd(last)}`}>
        <defs>
          <linearGradient id="hc-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.18" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={area} fill="url(#hc-fill)" />
        <path d={line} fill="none" stroke="var(--accent)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="mt-2 flex justify-between text-xs text-muted">
        <span>{day(t0)}</span>
        <span>
          High {usd(max)} · Low {usd(min)}
        </span>
        <span>Now</span>
      </div>
      <p className="mt-3 text-xs text-muted">
        Chainlink NAV history every 6 hours, valued at today&apos;s holdings. Flat stretches are weekends and holidays, when
        the feeds don&apos;t update.
      </p>
    </div>
  );
}
