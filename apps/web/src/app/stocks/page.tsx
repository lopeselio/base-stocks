import { api } from "@/lib/api";
import { StockSearch } from "@/components/StockSearch";

export const dynamic = "force-dynamic";

export const metadata = { title: "All tokenized stocks" };

export default async function StocksPage() {
  const [stocks, board, history] = await Promise.all([
    api.stocks(),
    api.board().catch(() => []),
    api.stockHistory().catch(() => null),
  ]);
  const feed = new Map(board.map((r) => [r.token.toLowerCase(), r]));
  const lines = new Map((history?.stocks ?? []).map((s) => [s.token.toLowerCase(), s.prices]));
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">All tokenized stocks</h1>
        <p className="mt-2 text-muted">
          {stocks.length} Coinbase tokenized stocks on Base, from the public Tokenized Stocks API. Sorted by onchain
          market value.
        </p>
      </div>
      <StockSearch
        stocks={stocks.map((s) => {
          const f = feed.get(s.contractAddress.toLowerCase());
          return {
            ...s,
            hasFeed: !!f,
            hasPool: !!f?.pool,
            premiumBps: f?.premiumBps,
            return30d: f?.return30d,
            spark: lines.get(s.contractAddress.toLowerCase()),
          };
        })}
      />
    </div>
  );
}
