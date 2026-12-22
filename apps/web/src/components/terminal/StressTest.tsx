"use client";

import { useId, useMemo, useState } from "react";
import { compactUsd } from "@/lib/format";

export interface StressLoan {
  symbol: string;
  cushion: number;
  borrowUsd: number;
  collateralUsd: number;
}

const MAX_DROP = 0.5;
const STEPS = 100;

/**
 * Drag a uniform drop across every stock and see how much debt crosses its liquidation line: a step curve from
 * each loan's cushion, with the chosen drop marked.
 */
export function StressTest({ loans, totalDebt }: { loans: StressLoan[]; totalDebt: number }) {
  const [drop, setDrop] = useState(0.1);
  const [metric, setMetric] = useState<"debt" | "loans">("debt");
  const id = useId();

  const curve = useMemo(() => {
    const sorted = [...loans].sort((a, b) => a.cushion - b.cushion);
    return Array.from({ length: STEPS + 1 }, (_, i) => {
      const d = (i / STEPS) * MAX_DROP;
      let debt = 0;
      let n = 0;
      for (const l of sorted) {
        if (l.cushion > d) break;
        debt += l.borrowUsd;
        n++;
      }
      return { d, debt, n };
    });
  }, [loans]);

  const at = curve[Math.round((drop / MAX_DROP) * STEPS)]!;
  const value = (p: (typeof curve)[number]) => (metric === "debt" ? p.debt : p.n);
  const top = Math.max(1, ...curve.map(value)) * 1.08;
  const W = 640;
  const H = 260;
  const x = (d: number) => (d / MAX_DROP) * W;
  const y = (v: number) => H - (v / top) * H;
  const path = curve.map((p, i) => `${i ? "L" : "M"}${x(p.d).toFixed(1)},${y(value(p)).toFixed(1)}`).join("");
  const crossedCollateral = loans.filter((l) => l.cushion <= drop).reduce((s, l) => s + l.collateralUsd, 0);

  return (
    <div className="grid overflow-hidden rounded-xl border border-line bg-surface lg:grid-cols-[280px_1fr]">
      <div className="space-y-5 border-b border-line p-5 lg:border-r lg:border-b-0">
        <div>
          <label htmlFor={id} className="text-xs text-muted">
            If every stock falls by
          </label>
          <div className="num mt-1 text-4xl font-semibold tracking-tight text-bad">−{Math.round(drop * 100)}%</div>
          <input
            id={id}
            type="range"
            min={0}
            max={MAX_DROP * 100}
            step={1}
            value={Math.round(drop * 100)}
            onChange={(e) => setDrop(Number(e.target.value) / 100)}
            className="mt-3 w-full accent-[var(--bad)]"
          />
          <div className="num flex justify-between text-[11px] text-muted">
            <span>0%</span>
            <span>−25%</span>
            <span>−50%</span>
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-4 text-sm">
          <div className="col-span-2">
            <dt className="text-xs text-muted">Debt past the line</dt>
            <dd className="num text-2xl font-semibold">{compactUsd(at.debt)}</dd>
            <dd className="text-xs text-muted">
              {totalDebt > 0 ? `${((at.debt / totalDebt) * 100).toFixed(1)}% of stock-backed debt` : "No debt"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Loans</dt>
            <dd className="num text-lg font-semibold">{at.n}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Collateral</dt>
            <dd className="num text-lg font-semibold">{compactUsd(crossedCollateral)}</dd>
          </div>
        </dl>
      </div>

      <div className="p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-medium">{metric === "debt" ? "Debt" : "Loans"} that cross the line</div>
            <div className="text-xs text-muted">by size of the drop, same drop for every stock</div>
          </div>
          <div role="radiogroup" aria-label="Measure" className="inline-flex rounded-lg border border-line p-0.5">
            {(["debt", "loans"] as const).map((m) => (
              <button
                key={m}
                role="radio"
                aria-checked={metric === m}
                onClick={() => setMetric(m)}
                className={`rounded-md px-3 py-1 text-xs ${metric === m ? "bg-ink text-bg" : "text-muted hover:text-ink"}`}
              >
                {m === "debt" ? "Debt" : "Loans"}
              </button>
            ))}
          </div>
        </div>
        <svg
          viewBox={`-56 -12 ${W + 70} ${H + 40}`}
          className="mt-4 w-full"
          role="img"
          aria-label={`At a ${Math.round(drop * 100)}% drop, ${compactUsd(at.debt)} of debt across ${at.n} loans crosses its liquidation line.`}
        >
          {[0, 0.5, 1].map((f) => (
            <g key={f}>
              <line x1={0} x2={W} y1={y(top * f)} y2={y(top * f)} className="stroke-line" strokeDasharray={f ? "3 4" : undefined} />
              <text x={-10} y={y(top * f) + 4} textAnchor="end" className="num fill-muted text-[11px]">
                {metric === "debt" ? compactUsd(top * f) : Math.round(top * f)}
              </text>
            </g>
          ))}
          {[0, 0.1, 0.2, 0.3, 0.4, 0.5].map((d) => (
            <text key={d} x={x(d)} y={H + 22} textAnchor="middle" className="num fill-muted text-[11px]">
              {d ? `−${d * 100}%` : "0%"}
            </text>
          ))}
          <path d={`${path}L${W},${H}L0,${H}Z`} className="fill-bad/10" />
          <path d={path} fill="none" className="stroke-bad" strokeWidth={2} strokeLinejoin="round" />
          <line x1={x(drop)} x2={x(drop)} y1={0} y2={H} className="stroke-bad" strokeDasharray="4 4" />
          <circle cx={x(drop)} cy={y(value(at))} r={5} className="fill-surface stroke-bad" strokeWidth={2.5} />
        </svg>
      </div>
    </div>
  );
}
