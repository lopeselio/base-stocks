import { api } from "@/lib/api";

/**
 * Coinbase's company logos, keyed by lowercase token address and by lowercase symbol (e.g. "aaplc").
 * Empty if the listing is unavailable.
 */
export async function stockIcons(): Promise<Map<string, string>> {
  const stocks = await api.stocks().catch(() => []);
  const m = new Map<string, string>();
  for (const s of stocks) {
    if (!s.iconUrl) continue;
    m.set(s.contractAddress.toLowerCase(), s.iconUrl);
    m.set(s.symbol.toLowerCase(), s.iconUrl);
  }
  return m;
}
