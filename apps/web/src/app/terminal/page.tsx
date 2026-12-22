import Link from "next/link";
import { api } from "@/lib/api";
import { compactUsd, pct, usd } from "@/lib/format";
import { stockIcons } from "@/lib/icons";
import { getGaps, THIN_USD } from "@/lib/terminal";
import { GapTable } from "@/components/terminal/GapTable";
import { Stat, StatStrip } from "@/components/terminal/Stat";
import { LogoStack } from "@/components/StockLogo";

export const dynamic = "force-dynamic";
export const metadata = { title: "Gaps · Terminal" };

export default async function GapsPage() {
  const [{ rows, at }, icons, baskets] = await Promise.all([
    getGaps(),
    stockIcons(),
    api.baskets().catch(() => []),
  ]);
  const deep = rows.filter((r) => r.liquidityUsd >= THIN_USD);
  const widest = [...deep].sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap))[0];
  const off = deep.filter((r) => Math.abs(r.gap) >= 0.005).length;
  const depth = rows.reduce((s, r) => s + r.liquidityUsd, 0);
  // The cheapest $1K buy against NAV, after fees and price impact.
  const best = deep
    .map((r) => {
      const q = r.quotes.find((x) => x.size === 1_000);
      return q?.buy ? { r, vs: q.buy / r.nav - 1 } : undefined;
    })
    .filter((x) => !!x)
    .sort((a, b) => a.vs - b.vs)[0];
  const basket = baskets.find((b) => b.market?.premiumBps !== undefined);
  const iconMap = Object.fromEntries(icons);

  return (
    <div className="space-y-6">
      <StatStrip>
        <Stat
          label="Widest gap"
          value={widest ? pct(widest.gap) : "–"}
          tone={widest && widest.gap < 0 ? "accent" : undefined}
          note={widest ? `${widest.symbol.replace(/c$/, "")}: pool ${usd(widest.market)} vs NAV ${usd(widest.nav)}` : undefined}
        />
        <Stat label="Off NAV by 0.5% or more" value={`${off} of ${deep.length}`} note="Pools with $25K or more" />
        <Stat
          label="Cheapest $1K buy vs NAV"
          value={best ? pct(best.vs) : "–"}
          tone={best && best.vs < 0 ? "good" : undefined}
          note={best ? `${best.r.symbol.replace(/c$/, "")}, after pool fee and price impact` : undefined}
        />
        <Stat label="Pool depth" value={compactUsd(depth)} note={`${rows.length} stock/USDC pools on Aerodrome`} />
      </StatStrip>

      {basket && basket.market?.premiumBps !== undefined && (
        <Link
          href={`/basket/${basket.address}`}
          className="group flex flex-wrap items-center justify-between gap-4 rounded-xl border border-accent/30 bg-accent/5 px-5 py-4 hover:border-accent"
        >
          <span className="flex items-center gap-3">
            <LogoStack
              size={22}
              items={basket.components.map((c) => ({ symbol: c.symbol, src: iconMap[c.token.toLowerCase()] }))}
            />
            <span>
              <span className="font-medium">{basket.symbol}</span>{" "}
              <span className="text-muted">
                is priced at {pct(basket.market.premiumBps / 1e4)} against its NAV of {usd(basket.navPerUnit)}, across{" "}
                {basket.components.length} pools in one trade.
              </span>
            </span>
          </span>
          <span className="text-sm font-medium text-accent-ink group-hover:underline">Trade {basket.symbol}</span>
        </Link>
      )}

      <GapTable rows={rows} icons={iconMap} thinUsd={THIN_USD} at={at} />

      <details className="rounded-xl border border-line bg-surface px-5 py-4 text-sm text-muted">
        <summary className="cursor-pointer font-medium text-ink">How these numbers are made</summary>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 leading-relaxed">
          <li>
            <b className="font-medium text-ink">NAV</b> is the Chainlink feed for each Coinbase tokenized stock. It
            moves only while the US market is open and holds the last close otherwise.
          </li>
          <li>
            <b className="font-medium text-ink">Pool</b> is the 30-minute time-weighted price of the stock/USDC
            Aerodrome Slipstream pool, which trades all week.
          </li>
          <li>
            <b className="font-medium text-ink">Buy and Sell</b> are real quotes: every size is simulated against the
            live pool in one call, so they include the pool fee and price impact. They don&apos;t include gas, which is
            cents on Base.
          </li>
          <li>
            A price below NAV is not free money. Tokens can&apos;t be redeemed for shares here, so a gap only pays if the
            pool moves back toward NAV. When the market is closed, the pool may simply be pricing news first.
          </li>
        </ul>
        <p className="mt-3">Updated every minute. Not financial advice.</p>
      </details>
    </div>
  );
}
