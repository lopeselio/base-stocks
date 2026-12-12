import { api } from "@/lib/api";
import { BasketBuilder } from "@/components/BasketBuilder";
import { stockIcons } from "@/lib/icons";

export const dynamic = "force-dynamic";

export default async function BuildPage() {
  // An API outage renders a notice instead of an error page.
  const [board, icons] = await Promise.all([api.board().catch(() => []), stockIcons()]);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Build a basket</h1>
        <p className="mt-2 max-w-2xl text-muted">
          Pick stocks and weights, and deploy your own onchain index. It holds the stocks 1:1, compounds dividends
          automatically, and is buyable with USDC when every component has an Aerodrome pool.
        </p>
      </div>
      {board.length === 0 && <p className="text-warn">Stock prices are unavailable right now. Try again shortly.</p>}
      <BasketBuilder
        stocks={board.map((r) => ({
          symbol: r.symbol,
          token: r.token,
          feed: r.feed,
          price: r.price,
          hasPool: !!r.pool,
          icon: icons.get(r.token.toLowerCase()),
        }))}
      />
    </div>
  );
}
