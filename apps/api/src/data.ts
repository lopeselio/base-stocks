import { createPublicClient, http, type Address } from "viem";
import { base } from "viem/chains";
import {
  KNOWN_STOCKS,
  StocksApi,
  feedFor,
  findUsdcPool,
  listBaskets,
  loadNavFeeds,
  poolFor,
  readBasket,
  readBasketMarket,
  readFeedPrice,
  readFeedPriceAt,
  readPoolPrice,
  readStock,
} from "@base-stocks/sdk";
import { cached, cachedBy } from "./cache.js";

/** JSON-safe shapes served by the API (bigints become decimal strings). */
export interface BoardRow {
  symbol: string;
  token: Address;
  price: number;
  updatedAt: number;
  stale: boolean;
  multiplier: number;
  pendingAt?: number;
  /** Chainlink NAV feed. */
  feed: Address;
  /** Aerodrome USDC pool TWAP (30 min). Keeps moving when the feed is frozen off-hours. */
  marketPrice?: number;
  /** (market - feed) / feed, in basis points. */
  premiumBps?: number;
  pool?: Address;
  /** NAV change over the last 7 / 30 days, as a fraction (0.05 = +5%). From Chainlink round history. */
  return7d?: number;
  return30d?: number;
}

export interface ListingRow {
  symbol: string;
  name: string;
  contractAddress: Address;
  multiplier: number;
  navPrice?: number;
  iconUrl?: string;
  supply: number;
}

export interface BasketJson {
  address: Address;
  name: string;
  symbol: string;
  totalSupply: string;
  navPerUnit: number;
  navFresh: boolean;
  maxPriceAge: number;
  components: {
    token: Address;
    symbol: string;
    unitAmount: string;
    sharesPerUnit: string;
    feed: Address;
    pool?: Address;
    marketPrice?: number;
  }[];
  /** Basket valued at Aerodrome pool TWAPs; present when every component has a pool. */
  market?: { navPerUnit: number; premiumBps?: number };
  /** Change in the value of one unit over 7 / 30 days at today's share counts, as a fraction. */
  return7d?: number;
  return30d?: number;
}

/** Best available price for one stock: a fresh NAV feed, else the pool TWAP, else a stale feed. */
export interface PriceJson {
  token: Address;
  symbol: string;
  price?: number;
  source: "feed" | "pool" | "stale-feed" | "none";
  feed?: { address: Address; price: number; updatedAt: number; stale: boolean };
  market?: { pool: Address; spot: number; twap?: number; twapSeconds: number; liquidity: string };
}

export interface Mag7Preview {
  nav: number;
  allFresh: boolean;
  components: { symbol: string; units: number; shares: number; price: number; value: number; stale: boolean }[];
}

export interface DataSource {
  board(): Promise<BoardRow[]>;
  stocks(): Promise<ListingRow[]>;
  mag7(): Promise<Mag7Preview>;
  baskets(): Promise<BasketJson[]>;
  basket(address: Address): Promise<BasketJson>;
  /** `id` is a token address or symbol (e.g. "ORCLc"). Rejects with NotFound for unknown stocks. */
  price(id: string): Promise<PriceJson>;
}

export class NotFoundError extends Error {}

const DAY = 86_400;
const change = (now: number, then: number | undefined) =>
  then && then > 0 ? Number((now / then - 1).toFixed(6)) : undefined;

const bps = (market: number | undefined, nav: number) =>
  market === undefined || nav <= 0 ? undefined : Math.round(((market - nav) / nav) * 10_000);

/** Fresh feed beats pool; pool beats a frozen feed. */
export function bestPrice(p: Pick<PriceJson, "feed" | "market">): Pick<PriceJson, "price" | "source"> {
  if (p.feed && !p.feed.stale) return { price: p.feed.price, source: "feed" };
  if (p.market?.twap !== undefined && BigInt(p.market.liquidity) > 0n) return { price: p.market.twap, source: "pool" };
  if (p.feed) return { price: p.feed.price, source: "stale-feed" };
  return { source: "none" };
}

export const MAG7 = ["AAPLc", "AMZNc", "GOOGLc", "METAc", "MSFTc", "NVDAc", "TSLAc"] as const;
export const MAG7_UNIT = 0.1;

/** Computed exactly like StockBasket.nav(): feed value treated as per-token. */
export function mag7FromBoard(board: BoardRow[]): Mag7Preview {
  const components = MAG7.map((sym) => {
    const r = board.find((b) => b.symbol === sym);
    if (!r) throw new Error(`missing ${sym} on board`);
    return {
      symbol: sym,
      units: MAG7_UNIT,
      shares: MAG7_UNIT * r.multiplier,
      price: r.price,
      value: MAG7_UNIT * r.price,
      stale: r.stale,
    };
  });
  return { components, nav: components.reduce((a, c) => a + c.value, 0), allFresh: components.every((c) => !c.stale) };
}

export function liveDataSource(opts: { rpcUrl?: string; factory?: Address } = {}): DataSource {
  const client = createPublicClient({ chain: base, transport: http(opts.rpcUrl), batch: { multicall: true } });
  const api = new StocksApi();

  /** Every stock with a NAV feed, from the API (falls back to the built-in list). */
  const feeds = cached(60 * 60_000, async (): Promise<{ token: Address; feed: Address }[]> => {
    try {
      return [...(await loadNavFeeds(api))].map(([token, feed]) => ({ token, feed }));
    } catch {
      return KNOWN_STOCKS.map((s) => ({ token: s.token, feed: s.feed }));
    }
  });

  /** NAV per feed 7 and 30 days ago. Slow (a binary search per feed), so cached for an hour. */
  const history = cached(60 * 60_000, async () => {
    const now = Math.floor(Date.now() / 1000);
    const out = new Map<string, { p7?: number; p30?: number }>();
    await Promise.all(
      (await feeds()).map(async (f) => {
        const [a, b] = await Promise.all(
          [7, 30].map((d) => readFeedPriceAt(client, f.feed, now - d * DAY).catch(() => undefined)),
        );
        out.set(f.token.toLowerCase(), { p7: a && Number(a.answer) / 1e8, p30: b && Number(b.answer) / 1e8 });
      }),
    );
    return out;
  });
  /** History if it is ready within `ms`; otherwise carry on without returns (the lookup keeps running and caches). */
  const historySoon = (ms = 6000) =>
    Promise.race([history().catch(() => undefined), new Promise<undefined>((r) => setTimeout(() => r(undefined), ms))]);

  const poolOf = cachedBy(
    60 * 60_000,
    async (token: Address) => poolFor(token) ?? (await findUsdcPool(client, token)) ?? null,
  );

  const board = cached(30_000, async (): Promise<BoardRow[]> => {
    const hist = await historySoon();
    const rows = await Promise.all(
      (await feeds()).map(async (f) => {
        const [state, price, pool] = await Promise.all([
          readStock(client, f.token),
          readFeedPrice(client, f.feed),
          poolOf(f.token).catch(() => null),
        ]);
        const market = pool ? await readPoolPrice(client, pool, f.token).catch(() => undefined) : undefined;
        const nav = Number(price.answer) / 1e8;
        const marketPrice = market && market.liquidity > 0n ? market.twapUsd : undefined;
        return {
          symbol: state.symbol,
          token: f.token,
          feed: f.feed,
          price: nav,
          updatedAt: price.updatedAt.getTime(),
          stale: price.stale,
          multiplier: Number(state.multiplier) / 1e18,
          pendingAt: state.pending?.effectiveAt.getTime(),
          marketPrice,
          premiumBps: bps(marketPrice, nav),
          pool: pool ?? undefined,
          return7d: change(nav, hist?.get(f.token.toLowerCase())?.p7),
          return30d: change(nav, hist?.get(f.token.toLowerCase())?.p30),
        };
      }),
    );
    return rows.sort((a, b) => a.symbol.localeCompare(b.symbol));
  });

  const stocks = cached(5 * 60_000, async (): Promise<ListingRow[]> => {
    const all = await api.listStocks();
    return all
      .map((s) => ({
        symbol: s.symbol,
        name: s.name,
        contractAddress: s.contractAddress,
        multiplier: s.multiplier,
        navPrice: s.navPrice,
        iconUrl: s.iconUrl,
        supply: s.totalSupply,
      }))
      .sort((a, b) => (b.navPrice ?? 0) * b.supply - (a.navPrice ?? 0) * a.supply);
  });

  const basket = cachedBy(15_000, async (address: Address): Promise<BasketJson> => {
    const b = await readBasket(client, address);
    const [m, hist, rows] = await Promise.all([
      readBasketMarket(client, b).catch(() => undefined),
      historySoon(),
      board().catch(() => [] as BoardRow[]),
    ]);
    // Value one unit now and N days ago at today's share counts (dividend reinvestment is ignored).
    const unitReturn = (key: "p7" | "p30") => {
      let now = 0;
      let then = 0;
      for (const c of b.components) {
        const price = rows.find((r) => r.token.toLowerCase() === c.token.toLowerCase())?.price;
        const past = hist?.get(c.token.toLowerCase())?.[key];
        if (price === undefined || past === undefined) return undefined;
        const shares = Number(c.sharesPerUnit) / 1e8; // underlying shares per basket unit, 8 decimals
        now += shares * price;
        then += shares * past;
      }
      return change(now, then);
    };
    return {
      return7d: unitReturn("p7"),
      return30d: unitReturn("p30"),
      address: b.address,
      name: b.name,
      symbol: b.symbol,
      totalSupply: b.totalSupply.toString(),
      navPerUnit: Number(b.navPerUnit) / 1e18,
      navFresh: b.navFresh,
      maxPriceAge: Number(b.maxPriceAge),
      components: b.components.map((c, i) => ({
        token: c.token,
        symbol: c.symbol,
        unitAmount: c.unitAmount.toString(),
        sharesPerUnit: c.sharesPerUnit.toString(),
        feed: c.feed,
        pool: m?.components[i]?.pool,
        marketPrice: m?.components[i]?.twapUsd,
      })),
      market:
        m?.marketNavPerUnit !== undefined ? { navPerUnit: m.marketNavPerUnit, premiumBps: m.premiumBps } : undefined,
    };
  });

  const price = cachedBy(30_000, async (id: string): Promise<PriceJson> => {
    let token: Address | undefined;
    if (/^0x[0-9a-fA-F]{40}$/.test(id)) token = id as Address;
    else {
      const k = id.toLowerCase();
      token = (await stocks()).find(
        (s) => s.symbol.toLowerCase() === k || s.symbol.toLowerCase() === `${k}c`,
      )?.contractAddress;
    }
    if (!token) throw new NotFoundError(`unknown stock ${id}`);

    await feeds(); // populates feedFor with the API's feed list
    const feedAddr = feedFor(token);
    const [state, feed, pool] = await Promise.all([
      readStock(client, token).catch(() => undefined),
      feedAddr ? readFeedPrice(client, feedAddr).catch(() => undefined) : undefined,
      poolOf(token).catch(() => null),
    ]);
    if (!state) throw new NotFoundError(`${id} is not a B20 stock`);
    const market = pool ? await readPoolPrice(client, pool, token).catch(() => undefined) : undefined;

    const out: Omit<PriceJson, "price" | "source"> = {
      token,
      symbol: state.symbol,
      feed: feed && {
        address: feed.feed,
        price: Number(feed.answer) / 1e8,
        updatedAt: feed.updatedAt.getTime(),
        stale: feed.stale,
      },
      market: market && {
        pool: market.pool,
        spot: market.spotUsd,
        twap: market.twapUsd,
        twapSeconds: market.twapSeconds,
        liquidity: market.liquidity.toString(),
      },
    };
    return { ...out, ...bestPrice(out) };
  });

  const baskets = cached(15_000, async () => {
    if (!opts.factory) return [];
    const addrs = await listBaskets(client, opts.factory);
    return Promise.all(addrs.map((a) => basket(a)));
  });

  return {
    board,
    stocks,
    baskets,
    basket,
    price,
    mag7: async () => mag7FromBoard(await board()),
  };
}
