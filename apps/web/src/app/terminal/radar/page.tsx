import { compactUsd, pct, short, usd } from "@/lib/format";
import { stockIcons } from "@/lib/icons";
import { session } from "@/lib/session";
import { getGaps, getRadar } from "@/lib/terminal";
import { Stat, StatStrip } from "@/components/terminal/Stat";
import { StressTest } from "@/components/terminal/StressTest";
import { StockLogo } from "@/components/StockLogo";

export const dynamic = "force-dynamic";
export const metadata = { title: "Liquidation radar · Terminal" };

export default async function RadarPage() {
  const [radar, gaps, icons] = await Promise.all([
    getRadar().catch(() => null),
    getGaps().catch(() => null),
    stockIcons(),
  ]);
  if (!radar)
    return (
      <p className="rounded-xl border border-line bg-surface p-8 text-center text-muted">
        Morpho&apos;s API didn&apos;t answer. Refresh in a minute.
      </p>
    );
  const { markets, loans } = radar;
  const collateral = markets.reduce((s, m) => s + m.collateralUsd, 0);
  const debt = markets.reduce((s, m) => s + m.borrowUsd, 0);
  const at10 = loans.filter((l) => l.cushion <= 0.1);
  const icon = (symbol: string) => icons.get(symbol.toLowerCase());
  // Loans under a dollar are dust: they count in the totals but would crowd the closest-to-liquidation list.
  const nearest = loans.filter((l) => l.borrowUsd >= 1).slice(0, 12);

  // Opening-gap model: if each stock reopened at its pool price, which loans would already be past the line?
  const open = session().open;
  const gapOf = new Map(gaps?.rows.map((r) => [r.symbol, r.gap]) ?? []);
  const opening = loans.filter((l) => {
    const g = gapOf.get(l.symbol);
    return g !== undefined && g < 0 && -g >= l.cushion;
  });
  const openingDebt = opening.reduce((s, l) => s + l.borrowUsd, 0);
  const falling = [...gapOf].filter(([, g]) => g < 0).length;

  return (
    <div className="space-y-6">
      <StatStrip>
        <Stat label="Stock collateral" value={compactUsd(collateral)} note={`${markets.length} Morpho markets on Base`} />
        <Stat
          label="Debt backed by it"
          value={compactUsd(debt)}
          note={collateral ? `${((debt / collateral) * 100).toFixed(1)}% of collateral` : undefined}
        />
        <Stat label="Loans" value={loans.length} note="With stock tokens as collateral" />
        <Stat
          label="Past the line at −10%"
          value={compactUsd(at10.reduce((s, l) => s + l.borrowUsd, 0))}
          tone={at10.length ? "bad" : undefined}
          note={`${at10.length} loan${at10.length === 1 ? "" : "s"}`}
        />
      </StatStrip>

      <section className="rounded-xl border border-line bg-surface px-5 py-4">
        {open ? (
          <>
            <div className="text-xs text-muted">US market is open</div>
            <p className="mt-1 text-lg font-medium">No opening gap to model right now.</p>
            <p className="mt-1 text-sm text-muted">
              NAV is live, so loans move with it. This comes back when the market closes and the pools keep trading.
            </p>
          </>
        ) : (
          <>
            <div className="text-xs text-muted">If the market reopened at today&apos;s pool prices</div>
            <p className="mt-1 text-lg font-medium">
              {opening.length === 0
                ? "No loan would open past its liquidation line."
                : `${compactUsd(openingDebt)} of debt across ${opening.length} loan${opening.length === 1 ? "" : "s"} would open past the line.`}
            </p>
            <p className="mt-1 text-sm text-muted">
              While the market is closed, Morpho prices collateral at the frozen NAV. {falling} stock
              {falling === 1 ? " trades" : "s trade"} below NAV in the pools now; when NAV catches up at the open, loans
              on them lose that cushion at once.
            </p>
          </>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Stress test</h2>
        <StressTest
          totalDebt={debt}
          loans={loans.map((l) => ({
            symbol: l.symbol,
            cushion: l.cushion,
            borrowUsd: l.borrowUsd,
            collateralUsd: l.collateralUsd,
          }))}
        />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Closest to liquidation</h2>
        <div className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="w-full min-w-[820px] text-sm">
            <thead className="text-left text-xs text-muted">
              <tr className="border-b border-line">
                <th className="px-4 py-3 font-medium">Borrower</th>
                <th className="px-4 py-3 font-medium">Collateral</th>
                <th className="px-4 py-3 text-right font-medium">Value</th>
                <th className="px-4 py-3 text-right font-medium">Debt</th>
                <th className="px-4 py-3 text-right font-medium" title="Debt over collateral, against the market's liquidation LTV">
                  LTV / limit
                </th>
                <th className="px-4 py-3 text-right font-medium">Price now</th>
                <th className="px-4 py-3 text-right font-medium">Liquidates at</th>
                <th className="w-[160px] px-4 py-3 font-medium">Cushion</th>
              </tr>
            </thead>
            <tbody>
              {nearest.map((l) => (
                <tr key={l.market + l.user} className="border-b border-line last:border-0 hover:bg-tint/60">
                  <td className="num px-4 py-3">
                    <a href={`https://basescan.org/address/${l.user}`} className="hover:text-accent-ink">
                      {short(l.user)}
                    </a>
                  </td>
                  <td className="px-4 py-3">
                    <span className="flex items-center gap-2 font-medium">
                      <StockLogo src={icon(l.symbol)} symbol={l.symbol} size={20} />
                      {l.symbol.replace(/c$/, "")}
                    </span>
                  </td>
                  <td className="num px-4 py-3 text-right">{usd(l.collateralUsd)}</td>
                  <td className="num px-4 py-3 text-right">{usd(l.borrowUsd)}</td>
                  <td className="num px-4 py-3 text-right">
                    {((l.borrowUsd / l.collateralUsd) * 100).toFixed(1)}%
                    <span className="text-muted"> / {(l.lltv * 100).toFixed(1)}%</span>
                  </td>
                  <td className="num px-4 py-3 text-right">{usd(l.price)}</td>
                  <td className="num px-4 py-3 text-right font-medium">{usd(l.liqPrice)}</td>
                  <td className="px-4 py-3">
                    <Cushion value={l.cushion} />
                  </td>
                </tr>
              ))}
              {loans.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-muted">
                    No open loans against stock tokens right now.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Markets</h2>
        <div className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="w-full min-w-[680px] text-sm">
            <thead className="text-left text-xs text-muted">
              <tr className="border-b border-line">
                <th className="px-4 py-3 font-medium">Collateral</th>
                <th className="px-4 py-3 text-right font-medium">Liquidation LTV</th>
                <th className="px-4 py-3 text-right font-medium">Collateral</th>
                <th className="px-4 py-3 text-right font-medium">Borrowed</th>
                <th className="px-4 py-3 text-right font-medium">Supplied</th>
                <th className="px-4 py-3 text-right font-medium">Utilization</th>
              </tr>
            </thead>
            <tbody>
              {markets.map((m) => (
                <tr key={m.id} className="border-b border-line last:border-0 hover:bg-tint/60">
                  <td className="px-4 py-3">
                    <a href={m.url} className="flex items-center gap-2 font-medium hover:text-accent-ink" title="Open on Morpho">
                      <StockLogo src={icon(m.symbol)} symbol={m.symbol} size={20} />
                      {m.symbol} / USDC
                    </a>
                  </td>
                  <td className="num px-4 py-3 text-right">{(m.lltv * 100).toFixed(1)}%</td>
                  <td className="num px-4 py-3 text-right">{usd(m.collateralUsd, 0)}</td>
                  <td className="num px-4 py-3 text-right">{usd(m.borrowUsd, 0)}</td>
                  <td className="num px-4 py-3 text-right">{usd(m.supplyUsd, 0)}</td>
                  <td className="num px-4 py-3 text-right">
                    {m.supplyUsd > 0 ? pct(m.borrowUsd / m.supplyUsd, 1).replace("+", "") : "–"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted">
          Loans and markets from Morpho&apos;s public API; prices are Morpho&apos;s. A loan can be liquidated once its
          debt passes the market&apos;s liquidation LTV. Not financial advice.
        </p>
      </section>
    </div>
  );
}

/** How far the collateral can fall before liquidation; the bar fills toward the line as the cushion shrinks. */
function Cushion({ value }: { value: number }) {
  const tone = value < 0.1 ? "bg-bad" : value < 0.25 ? "bg-warn" : "bg-good";
  const text = value < 0.1 ? "text-bad" : value < 0.25 ? "text-warn" : "text-muted";
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-tint" aria-hidden>
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${Math.min(100, (value / 0.5) * 100)}%` }} />
      </div>
      <span className={`num w-14 text-right text-xs ${text}`}>−{(value * 100).toFixed(1)}%</span>
    </div>
  );
}
