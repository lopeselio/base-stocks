"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { num, pct, usd } from "@/lib/format";
import { Change } from "@/components/Change";
import { LogoStack } from "@/components/StockLogo";

export interface BoardBasket {
  address: string;
  symbol: string;
  name: string;
  nav: number;
  logos: { symbol: string; src?: string }[];
  tickers: string;
  description?: string;
  note?: string;
  r7?: number;
  r30?: number;
  units: number;
  fresh: boolean;
  /** Value of one unit over 30 days, oldest first. */
  spark?: number[];
  vol?: number;
  drawdown?: number;
  /** Deployed by this project (has a description). */
  official: boolean;
}

type SortKey = "30d" | "7d" | "steady" | "size";
const SORTS: { key: SortKey; label: string }[] = [
  { key: "30d", label: "Best 30 days" },
  { key: "7d", label: "Best 7 days" },
  { key: "steady", label: "Steadiest" },
  { key: "size", label: "Largest" },
];

export function BasketLeaderboard({ items }: { items: BoardBasket[] }) {
  const [sort, setSort] = useState<SortKey>("30d");
  const [who, setWho] = useState<"all" | "official" | "community">("all");
  const list = useMemo(() => {
    const key = (b: BoardBasket) =>
      sort === "30d" ? (b.r30 ?? -9) : sort === "7d" ? (b.r7 ?? -9) : sort === "steady" ? -(b.vol ?? 9) : b.units * b.nav;
    return items
      .filter((b) => who === "all" || (who === "official") === b.official)
      .sort((a, b) => key(b) - key(a));
  }, [items, sort, who]);
  const community = items.filter((b) => !b.official).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {SORTS.map((s) => (
          <button
            key={s.key}
            onClick={() => setSort(s.key)}
            aria-pressed={sort === s.key}
            className={`rounded-full px-3 py-1 ${sort === s.key ? "bg-accent text-white" : "border border-line text-muted hover:text-ink"}`}
          >
            {s.label}
          </button>
        ))}
        <select
          value={who}
          onChange={(e) => setWho(e.target.value as typeof who)}
          aria-label="Who made the basket"
          className="ml-auto rounded-lg border border-line bg-surface px-2 py-1"
        >
          <option value="all">All baskets ({items.length})</option>
          <option value="official">Made by Punnet ({items.length - community})</option>
          <option value="community">Made by others ({community})</option>
        </select>
      </div>

      {list.length === 0 ? (
        <p className="rounded-xl border border-line bg-surface p-5 text-sm text-muted">
          No baskets here yet. <Link href="/build" className="text-accent-ink hover:underline">Build one</Link> and it shows up
          straight away.
        </p>
      ) : (
        <ol className="grid gap-4 sm:grid-cols-2">
          {list.map((b, i) => (
            <li key={b.address}>
              <Link href={`/basket/${b.address}`} className="block h-full rounded-xl border border-line bg-surface p-5 hover:border-accent">
                <div className="flex items-baseline gap-3">
                  <span className="num w-6 text-sm text-muted">{i + 1}</span>
                  <span className="font-semibold">{b.symbol}</span>
                  {!b.official && <span className="rounded-full bg-tint px-2 py-0.5 text-xs text-muted">Community</span>}
                  <span className="num ml-auto text-lg">{usd(b.nav)}</span>
                </div>
                <div className="mt-2 flex items-center gap-3">
                  <LogoStack size={22} items={b.logos} />
                  <p className="text-sm text-muted">
                    {b.name} · {b.tickers}
                  </p>
                </div>
                {b.spark && <Spark v={b.spark} />}
                {b.description && <p className="mt-2 text-sm leading-relaxed">{b.description}</p>}
                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
                  <span>
                    <span className="text-muted">7 days </span>
                    <Change value={b.r7} />
                  </span>
                  <span>
                    <span className="text-muted">30 days </span>
                    <Change value={b.r30} />
                  </span>
                  {b.drawdown !== undefined && (
                    <span>
                      <span className="text-muted">Deepest fall </span>
                      <span className="num">{pct(b.drawdown)}</span>
                    </span>
                  )}
                  {b.vol !== undefined && (
                    <span>
                      <span className="text-muted">Volatility </span>
                      <span className="num">{(b.vol * 100).toFixed(0)}%</span>
                    </span>
                  )}
                </div>
                {b.note && <p className="mt-2 text-xs text-muted">{b.note}</p>}
                <p className="mt-2 text-xs text-muted">
                  {num(b.units, 2)} units outstanding · {b.fresh ? "all feeds fresh" : "some feeds frozen (markets closed)"}
                </p>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function Spark({ v }: { v: number[] }) {
  const min = Math.min(...v);
  const span = Math.max(...v) - min || 1;
  const d = v.map((x, i) => `${i ? "L" : "M"}${((i / (v.length - 1)) * 100).toFixed(1)} ${(30 - ((x - min) / span) * 28).toFixed(1)}`).join(" ");
  const up = v[v.length - 1]! >= v[0]!;
  return (
    <svg viewBox="0 0 100 32" preserveAspectRatio="none" className="mt-3 h-10 w-full" aria-hidden>
      <path d={d} fill="none" stroke={up ? "var(--good)" : "var(--bad)"} strokeWidth="1.75" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
