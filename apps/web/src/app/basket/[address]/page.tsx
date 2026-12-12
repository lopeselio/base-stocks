import { notFound } from "next/navigation";
import { isBackfilled, themeOf } from "@/lib/themes";
import { isAddress, type Address } from "viem";
import { api } from "@/lib/api";
import { isTradingRestricted } from "@/lib/geo";
import { basescan, num, pct, short, usd } from "@/lib/format";
import { TradePanel } from "@/components/TradePanel";
import { ZapPanel } from "@/components/ZapPanel";
import { BASE_STOCKS_DEPLOYMENTS } from "@base-stocks/sdk";
import { ExplainBasket } from "@/components/ExplainBasket";
import { BuilderPerformance } from "@/components/BuilderPerformance";
import { WeekendPanel } from "@/components/WeekendPanel";
import { StockLogo } from "@/components/StockLogo";
import { stockIcons } from "@/lib/icons";

/** BasketZap (buy/sell baskets with USDC). Override with NEXT_PUBLIC_BASKET_ZAP, e.g. on a local fork. */
const ZAP = (process.env.NEXT_PUBLIC_BASKET_ZAP || BASE_STOCKS_DEPLOYMENTS.basketZap) as Address;

export const revalidate = 30;

export default async function BasketPage({ params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  if (!isAddress(address)) notFound();
  const isMag7 = address.toLowerCase() === BASE_STOCKS_DEPLOYMENTS.bMAG7.toLowerCase();
  const [basket, restricted, history, weekend, icons, board, mag7] = await Promise.all([
    api.basket(address as Address).catch(() => null),
    isTradingRestricted(),
    api.stockHistory().catch(() => null),
    isMag7 ? api.weekend().catch(() => null) : Promise.resolve(null),
    stockIcons(),
    api.board().catch(() => []),
    isMag7 ? Promise.resolve(null) : api.basket(BASE_STOCKS_DEPLOYMENTS.bMAG7).catch(() => null),
  ]);
  if (!basket) notFound();

  const nav = basket.navPerUnit;

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
      <div className="space-y-6">
        <div>
          <p className="text-sm text-muted">
            <a href={basescan(basket.address)} className="num hover:text-accent-ink">
              {short(basket.address)}
            </a>
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">
            {basket.symbol} <span className="text-muted">· {basket.name}</span>
          </h1>
          {themeOf(basket.address) && (
            <p className="mt-2 max-w-[60ch] leading-relaxed text-muted">{themeOf(basket.address)!.description}</p>
          )}
          <div className="mt-4 flex flex-wrap gap-8">
            <Stat label="NAV per unit" value={usd(nav)} />
            {basket.market && (
              <Stat
                label="Market value per unit"
                value={`${usd(basket.market.navPerUnit)}${
                  basket.market.premiumBps === undefined
                    ? ""
                    : ` (${basket.market.premiumBps >= 0 ? "+" : ""}${(basket.market.premiumBps / 100).toFixed(2)}%)`
                }`}
              />
            )}
            {basket.return30d !== undefined && (
              <Stat
                label={isBackfilled(themeOf(basket.address), 30) ? "Last 30 days (calculated)" : "Last 30 days"}
                value={pct(basket.return30d)}
              />
            )}
            <Stat label="Units outstanding" value={num(Number(basket.totalSupply) / 1e18, 4)} />
            <Stat label="Basket value" value={usd((nav * Number(basket.totalSupply)) / 1e18)} />
          </div>
          <div className="mt-5">
            <ExplainBasket address={basket.address} />
          </div>
          {!basket.navFresh && (
            <p className="mt-3 text-sm text-warn">
              One or more price feeds are stale (markets closed?). NAV is Friday&apos;s close; the market value above
              comes from 24/7 Aerodrome pools. Mint and redeem still work because they never use prices.
            </p>
          )}
        </div>

        {history && (
          <BuilderPerformance
            title="Last 30 days"
            selfLabel={basket.symbol}
            hist={history}
            holdings={new Map(basket.components.map((c) => [c.token.toLowerCase(), Number(c.unitAmount) / 1e8]))}
            benchmark={
              mag7 ? new Map(mag7.components.map((c) => [c.token.toLowerCase(), Number(c.unitAmount) / 1e8])) : undefined
            }
            labels={
              new Map(
                basket.components.map((c) => [c.token.toLowerCase(), { symbol: c.symbol, icon: icons.get(c.token.toLowerCase()) }]),
              )
            }
          />
        )}

        <div className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="w-full min-w-[520px] text-sm">
            <thead className="text-left text-xs text-muted">
              <tr className="border-b border-line">
                <th className="px-5 py-3 font-medium">Component</th>
                <th className="px-5 py-3 text-right font-medium">Tokens / unit</th>
                <th className="px-5 py-3 text-right font-medium">Shares / unit</th>
                <th className="px-5 py-3 text-right font-medium">Extra shares</th>
              </tr>
            </thead>
            <tbody>
              {basket.components.map((c) => (
                <tr key={c.token} className="border-b border-line last:border-0">
                  <td className="px-5 py-3">
                    <a href={basescan(c.token)} className="flex items-center gap-2.5 font-medium hover:text-accent-ink">
                      <StockLogo src={icons.get(c.token.toLowerCase())} symbol={c.symbol} size={24} />
                      {c.symbol}
                    </a>
                  </td>
                  <td className="num px-5 py-3 text-right">{num(Number(c.unitAmount) / 1e8, 8)}</td>
                  <td className="num px-5 py-3 text-right">{num(Number(c.sharesPerUnit) / 1e8, 8)}</td>
                  <td className="num px-5 py-3 text-right text-xs">
                    <Extra tokens={Number(c.unitAmount)} shares={Number(c.sharesPerUnit)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-sm text-muted">
          Shares per unit grow when dividends are reinvested, because each stock token&apos;s multiplier rises.{" "}
          {(() => {
            const added = basket.components.reduce((a, c) => {
              const m = Number(c.sharesPerUnit) / Number(c.unitAmount);
              const price = board.find((r) => r.token.toLowerCase() === c.token.toLowerCase())?.price ?? 0;
              return m > 1 && m < 1.5 ? a + (Number(c.unitAmount) / 1e8) * price * (1 - 1 / m) : a;
            }, 0);
            return added > 0
              ? `Reinvested dividends account for ${usd(added)} of each unit's ${usd(nav)}, with no one rebalancing.`
              : "The basket never needs rebalancing.";
          })()}
        </p>
        {weekend && (
          <div>
            <h2 className="mb-3 text-xl font-semibold tracking-tight">Lending price, right now</h2>
            <WeekendPanel
              w={weekend}
              icons={icons}
              history={history}
              holdings={new Map(basket.components.map((c) => [c.token.toLowerCase(), Number(c.unitAmount) / 1e8]))}
            />
          </div>
        )}
      </div>

      <div className="space-y-4">
        {ZAP && !restricted && basket.components.every((c) => c.pool) && (
          <ZapPanel
            zap={ZAP}
            basket={basket.address}
            symbol={basket.symbol}
            navPerUnit={nav}
            pools={basket.components.map((c) => c.pool!)}
            parts={basket.components.map((c) => ({
              symbol: c.symbol,
              icon: icons.get(c.token.toLowerCase()),
              unitAmount: Number(c.unitAmount) / 1e8,
              sharesPerUnit: Number(c.sharesPerUnit) / 1e8,
              price: board.find((r) => r.token.toLowerCase() === c.token.toLowerCase())?.price,
              marketPrice: c.marketPrice,
            }))}
          />
        )}
        <TradePanel
          basket={basket.address}
          symbol={basket.symbol}
          restricted={restricted}
          components={basket.components.map((c) => ({
            token: c.token,
            symbol: c.symbol,
            unitAmount: c.unitAmount,
            icon: icons.get(c.token.toLowerCase()),
          }))}
        />
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs text-muted">{label}</div>
      <div className="num text-xl font-semibold">{value}</div>
    </div>
  );
}

/** Shares above one per token: reinvested dividends, or a split when the multiplier is large. */
function Extra({ tokens, shares }: { tokens: number; shares: number }) {
  const m = shares / tokens;
  if (!Number.isFinite(m) || m <= 1.000001) return <span className="text-muted">–</span>;
  if (m >= 1.5) return <span className="text-muted">{Math.round(m)}:1 split</span>;
  return <span className="text-good">+{((m - 1) * 100).toFixed(2)}% dividends</span>;
}
