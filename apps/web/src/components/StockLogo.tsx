/* eslint-disable @next/next/no-img-element -- remote Coinbase icons, no optimisation needed at 20–28px */
import { api } from "@/lib/api";

/** Coinbase's company logos, keyed by lowercase token address. Empty if the listing is unavailable. */
export async function stockIcons(): Promise<Map<string, string>> {
  const stocks = await api.stocks().catch(() => []);
  return new Map(stocks.filter((s) => s.iconUrl).map((s) => [s.contractAddress.toLowerCase(), s.iconUrl!]));
}

/** One company logo; falls back to the ticker's first letter. */
export function StockLogo({ src, symbol, size = 24 }: { src?: string; symbol: string; size?: number }) {
  const style = { width: size, height: size };
  return src ? (
    <img src={src} alt="" width={size} height={size} style={style} className="shrink-0 rounded-full bg-white ring-2 ring-surface" />
  ) : (
    <span
      style={{ ...style, fontSize: size * 0.45 }}
      className="grid shrink-0 place-items-center rounded-full bg-tint font-semibold text-muted ring-2 ring-surface"
      aria-hidden
    >
      {symbol[0]}
    </span>
  );
}

/** Overlapping logos for a basket's components. */
export function LogoStack({
  items,
  size = 24,
}: {
  items: { symbol: string; src?: string }[];
  size?: number;
}) {
  return (
    <span className="flex items-center" aria-label={items.map((i) => i.symbol).join(", ")}>
      {items.map((i, k) => (
        <span key={i.symbol} style={{ marginLeft: k ? -size * 0.3 : 0 }}>
          <StockLogo src={i.src} symbol={i.symbol} size={size} />
        </span>
      ))}
    </span>
  );
}
