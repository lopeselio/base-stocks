import type { StockHistoryJson } from "@/lib/api";
import { closures, valueSeries, type Holdings } from "@/lib/perf";
import { pct } from "@/lib/format";

const day = (t: number) =>
  new Date(t * 1000).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

/**
 * How far prices jumped over recent weekends, from Chainlink history: the gap a lender is exposed to while the feeds
 * are frozen, against the band at which BasketOracle stops pricing.
 */
export function WeekendGaps({
  hist,
  holdings,
  bandBps,
  label = "bMAG7",
}: {
  hist: StockHistoryJson;
  holdings: Holdings;
  bandBps: number;
  label?: string;
}) {
  const basket = valueSeries(hist, holdings);
  if (!basket) return null;
  // Closure dates come from the holdings' own feeds (a single feed ticking over a weekend shouldn't hide it);
  // the basket's gap is then its value just before reopening against just after.
  const stocks = hist.stocks.filter((s) => holdings.has(s.token.toLowerCase()));
  const calendar = stocks
    .map((s) => closures(s.prices, hist.from, hist.step))
    .reduce((a, b) => (b.length > a.length ? b : a), [] as ReturnType<typeof closures>);
  const at = (t: number) => basket.v[basket.t.indexOf(t)];
  const gaps = calendar
    .map((g) => {
      const before = at(g.reopenedAt - hist.step);
      const after = at(g.reopenedAt);
      return before && after ? { ...g, gap: after / before - 1 } : undefined;
    })
    .filter((g): g is NonNullable<typeof g> => !!g);
  if (gaps.length === 0) return null;
  const rows = gaps.slice(-4).map((g) => {
    // The stock that moved most across the same closure.
    let worst: { symbol: string; gap: number } | undefined;
    for (const s of stocks) {
      const a = s.prices[Math.round((g.reopenedAt - hist.from) / hist.step) - 1];
      const b = s.prices[Math.round((g.reopenedAt - hist.from) / hist.step)];
      if (a == null || b == null) continue;
      const x = b / a - 1;
      if (!worst || Math.abs(x) > Math.abs(worst.gap)) worst = { symbol: s.symbol.replace(/c$/, ""), gap: x };
    }
    return { ...g, worst };
  });
  const band = bandBps / 1e4;
  const biggest = Math.max(...rows.map((r) => Math.abs(r.worst?.gap ?? 0)));

  return (
    <div className="mt-6">
      <h3 className="font-medium">Past weekends</h3>
      <p className="mt-1 text-sm text-muted">
        How far prices jumped between the last price before a closure and the first one after, from Chainlink history.
      </p>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[480px] text-sm">
          <thead className="text-left text-xs text-muted">
            <tr className="border-b border-line">
              <th className="py-2 font-medium">Closed</th>
              <th className="py-2 font-medium">Reopened</th>
              <th className="py-2 text-right font-medium">{label}</th>
              <th className="py-2 text-right font-medium">Biggest single stock</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.closedAt} className="border-b border-line last:border-0">
                <td className="py-2">{day(r.closedAt)}</td>
                <td className="py-2">{day(r.reopenedAt)}</td>
                <td className={`num py-2 text-right ${r.gap >= 0 ? "text-good" : "text-bad"}`}>{pct(r.gap)}</td>
                <td className={`num py-2 text-right ${r.worst && Math.abs(r.worst.gap) > band ? "text-bad" : ""}`}>
                  {r.worst ? `${r.worst.symbol} ${pct(r.worst.gap)}` : "–"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-muted">
        {biggest > band
          ? `At least one stock gapped more than the ${bandBps / 100}% band, which would have paused borrowing that weekend.`
          : `No stock gapped more than the ${bandBps / 100}% band, so borrowing would have stayed open on pool prices.`}{" "}
        Prices are sampled every 6 hours.
      </p>
    </div>
  );
}
