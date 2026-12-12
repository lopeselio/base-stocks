/**
 * Draft baskets in a link: /build?b=NVDA.6-MSFT.1&n=Chips&s=bCHIP&v=100
 * Tickers drop the trailing "c" of the token symbol; weights are whole numbers 1 to 10.
 */
export interface DraftParams {
  picks: { ticker: string; weight: number }[];
  name?: string;
  symbol?: string;
  value?: number;
}

const tick = (s: string) => s.replace(/c$/, "").toUpperCase();

export function parseDraft(q: Record<string, string | string[] | undefined>): DraftParams | undefined {
  const one = (k: string) => (Array.isArray(q[k]) ? q[k]![0] : q[k]) as string | undefined;
  const b = one("b");
  if (!b) return undefined;
  const picks = b
    .split("-")
    .map((x) => {
      const [t, w] = x.split(".");
      return { ticker: (t ?? "").toUpperCase().slice(0, 8), weight: Math.min(10, Math.max(1, Math.round(Number(w) || 1))) };
    })
    .filter((p) => /^[A-Z0-9.]{1,8}$/.test(p.ticker))
    .slice(0, 12);
  if (picks.length === 0) return undefined;
  const v = Number(one("v"));
  return {
    picks,
    name: one("n")?.slice(0, 60),
    symbol: one("s")?.replace(/[^A-Za-z0-9]/g, "").slice(0, 11),
    value: v > 0 && v < 1e6 ? v : undefined,
  };
}

export function draftQuery(d: { picks: { symbol: string; weight: number }[]; name?: string; symbol?: string; value?: number }) {
  const q = new URLSearchParams();
  q.set("b", d.picks.map((p) => `${tick(p.symbol)}.${Math.round(p.weight)}`).join("-"));
  if (d.name) q.set("n", d.name);
  if (d.symbol) q.set("s", d.symbol);
  if (d.value && d.value !== 100) q.set("v", String(d.value));
  return q.toString();
}

/** Token amounts per unit for a draft, at today's prices. Keyed by lowercase token. */
export function draftHoldings(
  picks: { ticker: string; weight: number }[],
  stocks: { symbol: string; token: string; price: number }[],
  value = 100,
) {
  const found = picks
    .map((p) => ({ p, s: stocks.find((s) => tick(s.symbol) === p.ticker) }))
    .filter((x): x is { p: (typeof picks)[number]; s: (typeof stocks)[number] } => !!x.s && x.s.price > 0);
  const total = found.reduce((a, x) => a + x.p.weight, 0) || 1;
  return {
    found,
    holdings: new Map(found.map((x) => [x.s.token.toLowerCase(), (value * x.p.weight) / total / x.s.price])),
  };
}
