"use client";

import { useMemo, useState } from "react";
import { basescan, compactUsd, num, usd } from "@/lib/format";
import { StockLogo } from "@/components/StockLogo";
import { Sparkline } from "@/components/BuilderPerformance";
import { Change } from "@/components/Change";

interface Row {
  symbol: string;
  name: string;
  contractAddress: string;
  multiplier: number;
  navPrice?: number;
  supply: number;
  iconUrl?: string;
  hasFeed?: boolean;
  hasPool?: boolean;
  premiumBps?: number;
  return30d?: number;
  spark?: (number | null)[];
}

export function StockSearch({ stocks }: { stocks: Row[] }) {
  const [q, setQ] = useState("");
  const [onlyFeed, setOnlyFeed] = useState(false);
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return stocks.filter(
      (r) => (!onlyFeed || r.hasFeed) && (!s || r.symbol.toLowerCase().includes(s) || r.name.toLowerCase().includes(s)),
    );
  }, [q, stocks, onlyFeed]);
  const feeds = stocks.filter((r) => r.hasFeed).length;

  return (
    <div className="space-y-3">
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search ticker or company"
        aria-label="Search stocks"
        className="w-full rounded-lg border border-line bg-surface px-4 py-2.5 outline-none focus:border-accent"
      />
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span>{rows.length} shown</span>
        <label className="flex cursor-pointer items-center gap-1.5">
          <input type="checkbox" checked={onlyFeed} onChange={(e) => setOnlyFeed(e.target.checked)} />
          Only the {feeds} with a Chainlink price (these can go in baskets)
        </label>
      </div>
      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="w-full min-w-[860px] text-sm">
          <thead className="text-left text-xs text-muted">
            <tr className="border-b border-line">
              <th className="px-5 py-3 font-medium">Stock</th>
              <th className="px-5 py-3 text-right font-medium">NAV</th>
              <th className="px-5 py-3 font-medium">30 days</th>
              <th className="px-5 py-3 font-medium">Price sources</th>
              <th className="px-5 py-3 text-right font-medium">Shares / token</th>
              <th className="px-5 py-3 text-right font-medium">Onchain value</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.contractAddress} className="border-b border-line last:border-0">
                <td className="px-5 py-3">
                  <div className="flex items-center gap-3">
                    <StockLogo src={r.iconUrl} symbol={r.symbol} size={28} />
                    <div>
                      <a href={basescan(r.contractAddress)} className="font-medium hover:text-accent-ink">
                        {r.symbol}
                      </a>
                      <div className="text-xs text-muted">{r.name}</div>
                    </div>
                  </div>
                </td>
                <td className="num px-5 py-3 text-right">{r.navPrice ? usd(r.navPrice) : "—"}</td>
                <td className="w-36 px-5 py-3">
                  {r.spark ? (
                    <div>
                      <Sparkline prices={r.spark} />
                      <Change value={r.return30d} className="text-xs" />
                    </div>
                  ) : (
                    <span className="text-xs text-muted">–</span>
                  )}
                </td>
                <td className="px-5 py-3 text-xs">
                  {r.hasFeed ? (
                    <span className="flex flex-wrap gap-1">
                      <span className="rounded-full bg-tint px-2 py-0.5">Chainlink</span>
                      {r.hasPool && (
                        <span className="rounded-full bg-tint px-2 py-0.5" title="Aerodrome pool price vs feed">
                          Pool {r.premiumBps === undefined ? "" : `${r.premiumBps >= 0 ? "+" : ""}${(r.premiumBps / 100).toFixed(2)}%`}
                        </span>
                      )}
                    </span>
                  ) : (
                    <span className="text-muted">Issuer price only</span>
                  )}
                </td>
                <td className="num px-5 py-3 text-right">{num(r.multiplier, 6)}</td>
                <td className="num px-5 py-3 text-right">{r.navPrice ? compactUsd(r.navPrice * r.supply) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
