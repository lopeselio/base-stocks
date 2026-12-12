import { BMAG7_MORPHO_MARKET_ID } from "@base-stocks/sdk";
import type { WeekendJson } from "@/lib/api";
import { basescan, usd } from "@/lib/format";
import { Logo } from "@/components/Brand";
import { StockLogo } from "@/components/StockLogo";
import { Pip } from "@/components/Pip";
import { BorrowSimulator } from "@/components/BorrowSimulator";
import { WeekendGaps } from "@/components/WeekendGaps";
import type { StockHistoryJson } from "@/lib/api";
import type { Holdings } from "@/lib/perf";

const utc = (s: number) =>
  new Date(s * 1000).toLocaleString("en-GB", {
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  }) + " UTC";

function hoursAgo(s: number) {
  const h = (Date.now() / 1000 - s) / 3600;
  return h < 1 ? "less than an hour ago" : `${Math.round(h)} hours ago`;
}

/** Live: what a lender would see for bMAG7 right now, feed vs pool vs the guarded oracle. */
export function WeekendPanel({
  w,
  icons,
  history,
  holdings,
}: {
  w: WeekendJson;
  icons?: Map<string, string>;
  history?: StockHistoryJson | null;
  holdings?: Holdings;
}) {
  const now = Date.now() / 1000;
  const day = new Date().getUTCDay();
  const closed = day === 6 || day === 0 || now - w.feedsUpdatedAt > 6 * 3600;
  const fromPools = w.components.filter((c) => c.source === "pool").length;
  const open = w.oracle_.ok;
  const gap = w.marketValue === undefined ? undefined : (w.marketValue / w.feedValue - 1) * 100;

  let note: string;
  if (!w.oracle_.ok) note = `The oracle refuses to price (${w.oracle_.reason}), so the Morpho market pauses instead of liquidating anyone.`;
  else if (w.oracle_.poolPriced > 0)
    note = `${w.oracle_.poolPriced} of ${w.components.length} stocks are priced from Aerodrome, each within ${w.maxDeviationBps / 100}% of its last feed price.`;
  else if (closed)
    note = `Feeds are still trusted until ${utc(w.feedsTrustedUntil)}. After that the oracle switches to Aerodrome prices, as long as each stays within ${w.maxDeviationBps / 100}% of Friday's close.`;
  else note = "Markets are open and every feed is fresh, so the oracle uses Chainlink.";

  return (
    <div className="rounded-3xl border border-line bg-surface p-5 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Pip
            mood={closed ? "asleep" : "awake"}
            size={44}
            title={closed ? "Pip is asleep: markets are closed" : "Pip is awake: markets are open"}
          />
          <span className="relative flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-good opacity-60" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-good" />
          </span>
          <p className="font-medium">
            Live now: {closed ? "stock markets are closed" : "stock markets are open"}
          </p>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-sm font-medium text-white ${open ? "bg-good" : "bg-bad"}`}
        >
          {open ? "Borrowing open" : "Borrowing paused"}
        </span>
      </div>
      <p className="mt-2 text-sm text-muted">
        {closed && "Pip sleeps when markets close. Your basket doesn't: mint, redeem and borrow keep working. "}
        Chainlink feeds last updated {hoursAgo(w.feedsUpdatedAt)} ({utc(w.feedsUpdatedAt)}).
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <Figure label="Chainlink value" value={usd(w.feedValue)} sub={closed ? "Frozen until markets reopen" : "Updates while markets are open"} />
        <Figure
          label="Aerodrome value, 24/7"
          value={w.marketValue === undefined ? "–" : usd(w.marketValue)}
          sub={gap === undefined ? "No pool price" : `${gap >= 0 ? "+" : ""}${gap.toFixed(2)}% vs Chainlink`}
        />
        <Figure
          strong
          label="What lenders use"
          value={w.oracle_.ok ? usd(w.oracle_.value) : "Paused"}
          sub={
            w.oracle_.ok
              ? w.oracle_.poolPriced
                ? `${w.oracle_.poolPriced} stocks from pools`
                : "All from fresh feeds"
              : "No safe price"
          }
        />
      </div>

      <p className="mt-5 max-w-[70ch] text-sm leading-relaxed">{note}</p>

      <div className="mt-5 overflow-x-auto">
        <table className="w-full min-w-[520px] text-sm">
          <thead className="text-left text-xs text-muted">
            <tr className="border-b border-line">
              <th className="py-2 font-medium">Stock</th>
              <th className="py-2 text-right font-medium">Chainlink</th>
              <th className="py-2 text-right font-medium">Aerodrome</th>
              <th className="py-2 text-right font-medium">Gap</th>
              <th className="py-2 text-right font-medium">Oracle uses</th>
            </tr>
          </thead>
          <tbody>
            {w.components.map((c) => (
              <tr key={c.symbol} className="border-b border-line last:border-0">
                <td className="py-2 font-medium">
                  <span className="flex items-center gap-2">
                    <StockLogo src={icons?.get(c.symbol.toLowerCase())} symbol={c.symbol} size={20} />
                    {c.symbol.replace(/c$/, "")}
                  </span>
                </td>
                <td className="num py-2 text-right">{usd(c.feedPrice)}</td>
                <td className="num py-2 text-right">{c.marketPrice === undefined ? "–" : usd(c.marketPrice)}</td>
                <td
                  className={`num py-2 text-right ${c.gapBps !== undefined && Math.abs(c.gapBps) > w.maxDeviationBps ? "text-bad" : "text-muted"}`}
                >
                  {c.gapBps === undefined ? "–" : `${c.gapBps >= 0 ? "+" : ""}${(c.gapBps / 100).toFixed(2)}%`}
                </td>
                <td className="py-2 text-right">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs ${c.source === "feed" ? "bg-tint text-ink" : c.source === "pool" ? "bg-accent text-white" : "bg-bad text-white"}`}
                  >
                    {c.source === "feed" ? "Feed" : c.source === "pool" ? "Pool" : "Paused"}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {(() => {
        const widest = w.components
          .filter((c) => c.gapBps !== undefined)
          .sort((a, b) => Math.abs(b.gapBps!) - Math.abs(a.gapBps!))[0];
        return (
          <BorrowSimulator
            value={w.oracle_.ok ? w.oracle_.value : w.feedValue}
            bandBps={w.maxDeviationBps}
            largestGapBps={widest?.gapBps}
            largestGapSymbol={widest?.symbol.replace(/c$/, "")}
          />
        );
      })()}

      {history && holdings && <WeekendGaps hist={history} holdings={holdings} bandBps={w.maxDeviationBps} />}

      <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        <span className="flex items-center gap-1.5">
          <Logo size={14} /> Read from{" "}
          <a href={basescan(w.oracle)} className="text-accent-ink hover:underline">
            BasketOracle
          </a>{" "}
          on Base, every 30 seconds.
        </span>
        <a
          href={`https://app.morpho.org/base/market/${BMAG7_MORPHO_MARKET_ID}`}
          className="text-accent-ink hover:underline"
        >
          Morpho market
        </a>
        {fromPools === 0 && closed && <span>Next switch: {utc(w.feedsTrustedUntil)}</span>}
      </p>
    </div>
  );
}

function Figure({ label, value, sub, strong }: { label: string; value: string; sub: string; strong?: boolean }) {
  return (
    <div className={`rounded-2xl p-4 ${strong ? "bg-accent text-white" : "bg-tint"}`}>
      <p className={`text-sm ${strong ? "text-white/80" : "text-muted"}`}>{label}</p>
      <p className="num mt-1 text-3xl font-semibold tracking-tight">{value}</p>
      <p className={`mt-1 text-xs ${strong ? "text-white/80" : "text-muted"}`}>{sub}</p>
    </div>
  );
}
