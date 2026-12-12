import { api } from "@/lib/api";
import { Portfolio } from "@/components/Portfolio";

export const dynamic = "force-dynamic";
export const metadata = { title: "Portfolio" };

export default async function PortfolioPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const q = await searchParams;
  const address = typeof q.address === "string" ? q.address : undefined;
  const [baskets, listings, board] = await Promise.all([
    api.baskets().catch(() => []),
    api.stocks().catch(() => []),
    api.board().catch(() => []),
  ]);
  const feed = new Map(board.map((r) => [r.token.toLowerCase(), r]));
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Portfolio</h1>
        <p className="mt-2 max-w-2xl text-muted">
          Your baskets and tokenized stocks on Base, and the company shares you own through them, added up across
          baskets. Connect a wallet, or paste any address to look.
        </p>
      </div>
      <Portfolio
        initialAddress={address}
        baskets={baskets.map((b) => ({
          address: b.address,
          symbol: b.symbol,
          name: b.name,
          nav: b.navPerUnit,
          market: b.market?.navPerUnit,
          r30: b.return30d,
          components: b.components.map((c) => ({
            token: c.token,
            sharesPerUnit: Number(c.sharesPerUnit) / 1e8,
            unitAmount: Number(c.unitAmount) / 1e8,
          })),
        }))}
        stocks={listings.map((l) => {
          const f = feed.get(l.contractAddress.toLowerCase());
          return {
            token: l.contractAddress,
            symbol: l.symbol,
            name: l.name,
            icon: l.iconUrl,
            multiplier: l.multiplier,
            price: f?.price ?? l.navPrice,
            marketPrice: f?.marketPrice,
            r30: f?.return30d,
          };
        })}
      />
    </div>
  );
}
