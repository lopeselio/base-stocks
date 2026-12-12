import Link from "next/link";
import { api } from "@/lib/api";
import { ago, basescan, num, usd } from "@/lib/format";
import { Change } from "@/components/Change";
import { isBackfilled, themeOf } from "@/lib/themes";
import { StockLogo } from "@/components/StockLogo";
import { stockIcons } from "@/lib/icons";
import { statsOf, valueSeries } from "@/lib/perf";
import { BasketLeaderboard } from "@/components/BasketLeaderboard";

export const dynamic = "force-dynamic";

export default async function Markets() {
  const [board, preview, deployed, icons, history] = await Promise.all([
    api.board(),
    api.mag7(),
    api.baskets().catch(() => []),
    stockIcons(),
    api.stockHistory().catch(() => null),
  ]);

  return (
    <div className="space-y-14">
      <section className="max-w-3xl space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight">Markets</h1>
        <p className="leading-relaxed text-muted">
          Baskets on Base and the live price of every stock with a Chainlink feed, next to its 24/7 Aerodrome market
          price.
        </p>
      </section>

      <section className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <h2 className="text-xl font-semibold">Basket leaderboard</h2>
          {deployed.length === 0 && <span className="text-sm text-muted">Preview, not yet deployed</span>}
        </div>

        {deployed.length > 0 ? (
          <BasketLeaderboard
            items={deployed.map((b) => {
              const theme = themeOf(b.address);
              const series = history
                ? valueSeries(history, new Map(b.components.map((c) => [c.token.toLowerCase(), Number(c.unitAmount) / 1e8])))
                : undefined;
              const st = series ? statsOf(series) : undefined;
              return {
                address: b.address,
                symbol: b.symbol,
                name: b.name,
                nav: b.navPerUnit,
                logos: b.components.map((c) => ({ symbol: c.symbol, src: icons.get(c.token.toLowerCase()) })),
                tickers: b.components.map((c) => c.symbol.replace(/c$/, "")).join(" "),
                description: theme?.description,
                note: isBackfilled(theme, 30)
                  ? `Launched ${theme!.launched}. Returns before launch are calculated from its stocks.`
                  : undefined,
                r7: b.return7d,
                r30: b.return30d,
                units: Number(b.totalSupply) / 1e18,
                fresh: b.navFresh,
                spark: series?.v.filter((_, i) => i % 2 === 0).map((x) => Number(x.toFixed(3))),
                vol: st?.vol,
                drawdown: st?.drawdown,
                official: !!theme,
              };
            })}
          />
        ) : (
          <div className="rounded-xl border border-line bg-surface">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line p-5">
              <div>
                <div className="font-semibold">bMAG7 · Base Mag7</div>
                <div className="text-sm text-muted">0.1 of each Magnificent 7 stock per basket unit</div>
              </div>
              <div className="text-right">
                <div className="num text-2xl font-semibold">{usd(preview.nav)}</div>
                <div className="text-xs text-muted">
                  NAV per unit · {preview.allFresh ? "all feeds fresh" : "some feeds stale"}
                </div>
              </div>
            </div>
            <ComponentTable rows={preview.components.map((c) => ({ ...c, icon: icons.get(c.symbol.toLowerCase()) }))} />
          </div>
        )}
      </section>

      <section className="space-y-4">
        <div className="flex items-end justify-between">
          <h2 className="text-xl font-semibold">Live board</h2>
          <Link href="/stocks" className="text-sm text-accent-ink">
            All listed stocks →
          </Link>
        </div>
        <div className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="text-left text-xs text-muted">
              <tr className="border-b border-line">
                <th className="px-5 py-3 font-medium">Stock</th>
                <th className="px-5 py-3 text-right font-medium">NAV</th>
                <th className="px-5 py-3 text-right font-medium" title="Aerodrome USDC pool, 30-min TWAP. Trades 24/7.">
                  Market (24/7)
                </th>
                <th className="px-5 py-3 text-right font-medium">7 days</th>
                <th className="px-5 py-3 text-right font-medium">30 days</th>
                <th className="px-5 py-3 text-right font-medium">Shares per token</th>
                <th className="px-5 py-3 text-right font-medium">Feed updated</th>
              </tr>
            </thead>
            <tbody>
              {board.map((r) => (
                <tr key={r.symbol} className="border-b border-line last:border-0">
                  <td className="px-5 py-3">
                    <a href={basescan(r.token)} className="flex items-center gap-2.5 font-medium hover:text-accent-ink">
                      <StockLogo src={icons.get(r.token.toLowerCase())} symbol={r.symbol} size={22} />
                      {r.symbol}
                    </a>
                  </td>
                  <td className="num px-5 py-3 text-right">{usd(r.price)}</td>
                  <td className="num px-5 py-3 text-right">
                    {r.marketPrice === undefined ? (
                      <span className="text-muted">–</span>
                    ) : (
                      <>
                        {usd(r.marketPrice)}
                        {r.premiumBps !== undefined && (
                          <span
                            className={`ml-1 text-xs ${Math.abs(r.premiumBps) >= 100 ? "text-warn" : "text-muted"}`}
                          >
                            {r.premiumBps >= 0 ? "+" : ""}
                            {(r.premiumBps / 100).toFixed(2)}%
                          </span>
                        )}
                      </>
                    )}
                  </td>
                  <td className="px-5 py-3 text-right">
                    <Change value={r.return7d} />
                  </td>
                  <td className="px-5 py-3 text-right">
                    <Change value={r.return30d} />
                  </td>
                  <td className="num px-5 py-3 text-right">
                    {num(r.multiplier, 6)}
                    {r.pendingAt && <span className="ml-2 text-xs text-warn">change scheduled</span>}
                  </td>
                  <td className={`px-5 py-3 text-right ${r.stale ? "text-warn" : "text-muted"}`}>
                    {ago(r.updatedAt)}
                    {r.stale && " · stale"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function ComponentTable({
  rows,
}: {
  rows: { symbol: string; units: number; shares: number; price: number; value: number; stale: boolean; icon?: string }[];
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-sm">
        <thead className="text-left text-xs text-muted">
          <tr className="border-b border-line">
            <th className="px-5 py-3 font-medium">Component</th>
            <th className="px-5 py-3 text-right font-medium">Tokens / unit</th>
            <th className="px-5 py-3 text-right font-medium">Shares / unit</th>
            <th className="px-5 py-3 text-right font-medium">Price</th>
            <th className="px-5 py-3 text-right font-medium">Value</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.symbol} className="border-b border-line last:border-0">
              <td className="px-5 py-3 font-medium">
                <span className="flex items-center gap-2.5">
                  <StockLogo src={c.icon} symbol={c.symbol} size={22} />
                  {c.symbol}
                </span>
              </td>
              <td className="num px-5 py-3 text-right">{num(c.units)}</td>
              <td className="num px-5 py-3 text-right">{num(c.shares, 8)}</td>
              <td className={`num px-5 py-3 text-right ${c.stale ? "text-warn" : ""}`}>{usd(c.price)}</td>
              <td className="num px-5 py-3 text-right">{usd(c.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
