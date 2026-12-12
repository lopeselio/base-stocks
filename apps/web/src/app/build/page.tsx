import { api } from "@/lib/api";
import type { Metadata } from "next";
import { BasketBuilder } from "@/components/BasketBuilder";
import { draftQuery, parseDraft } from "@/lib/draft";

type Search = Promise<Record<string, string | string[] | undefined>>;

export const dynamic = "force-dynamic";

export async function generateMetadata({ searchParams }: { searchParams: Search }): Promise<Metadata> {
  const d = parseDraft(await searchParams);
  if (!d) return { title: "Build a basket" };
  const title = d.name ? `${d.name} (draft basket)` : "A draft basket";
  const q = draftQuery({ ...d, picks: d.picks.map((p) => ({ symbol: p.ticker, weight: p.weight })) });
  const image = { url: `/api/og/draft?${q}`, width: 1200, height: 630 };
  const description = `${d.picks.map((p) => p.ticker).join(", ")}. See how it would have done over 30 days, then create it on Base.`;
  return {
    title,
    description,
    openGraph: { title, description, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image.url] },
  };
}

export default async function BuildPage({ searchParams }: { searchParams: Search }) {
  const draft = parseDraft(await searchParams);
  // An API outage renders a notice instead of an error page.
  const [board, listings, baskets, history] = await Promise.all([
    api.board().catch(() => []),
    api.stocks().catch(() => []),
    api.baskets().catch(() => []),
    api.stockHistory().catch(() => undefined),
  ]);
  const listing = new Map(listings.map((l) => [l.contractAddress.toLowerCase(), l]));
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Build a basket</h1>
        <p className="mt-2 max-w-2xl text-muted">
          Pick stocks and weights, and deploy your own onchain index. It holds the stocks 1:1, compounds dividends
          automatically, and is buyable with USDC when every stock has an Aerodrome pool.
        </p>
      </div>
      {board.length === 0 && <p className="text-warn">Stock prices are unavailable right now. Try again shortly.</p>}
      <BasketBuilder
        stocks={board.map((r) => {
          const l = listing.get(r.token.toLowerCase());
          return {
            symbol: r.symbol,
            name: l?.name,
            token: r.token,
            feed: r.feed,
            price: r.price,
            hasPool: !!r.pool,
            icon: l?.iconUrl,
            stale: r.stale,
            premiumBps: r.premiumBps,
            return7d: r.return7d,
            return30d: r.return30d,
          };
        })}
        baskets={baskets.map((b) => ({
          symbol: b.symbol,
          address: b.address,
          tokens: b.components.map((c) => c.token),
          amounts: b.components.map((c) => Number(c.unitAmount) / 1e8),
          return7d: b.return7d,
          return30d: b.return30d,
        }))}
        history={history}
        initial={draft}
      />
    </div>
  );
}
