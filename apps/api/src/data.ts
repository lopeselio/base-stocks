import { BaseError, ContractFunctionRevertedError, createPublicClient, fallback, http, type Address } from "viem";
import { base } from "viem/chains";
import {
  BASE_STOCKS_DEPLOYMENTS,
  KNOWN_STOCKS,
  aggregatorV3Abi,
  basketOracleAbi,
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

/** The weekend story for one basket: frozen feeds, the 24/7 pool price, and what the guarded oracle answers now. */
export interface WeekendJson {
  basket: Address;
  symbol: string;
  oracle: Address;
  /** Value from Chainlink NAV feeds (frozen while markets are closed). */
  feedValue: number;
  /** Value from Aerodrome 30-minute TWAPs. */
  marketValue?: number;
  /** The oldest feed update among the components, and when the oracle stops trusting it (updatedAt + maxFeedAge). */
  feedsUpdatedAt: number;
  feedsTrustedUntil: number;
  maxFeedAgeSeconds: number;
  maxDeviationBps: number;
  /** What BasketOracle.navPerUnit() returns right now, or why it reverted (lending pauses). */
  oracle_: { ok: true; value: number; poolPriced: number } | { ok: false; reason: string };
  components: {
    symbol: string;
    feedPrice: number;
    updatedAt: number;
    marketPrice?: number;
    gapBps?: number;
    source: "feed" | "pool" | "paused";
  }[];
}

export interface HistoryJson {
  basket: Address;
  /** Value of one unit at today's token counts, sampled every 6 hours; from the latest-starting feed onwards. */
  points: { t: number; value: number }[];
}

/** Price history for every stock with a feed, on one shared 6-hour grid, so clients can value any mix instantly. */
export interface StockHistoryJson {
  /** Unix seconds of the first point, and the spacing between points. */
  from: number;
  step: number;
  stocks: { symbol: string; token: Address; prices: (number | null)[] }[];
}

export interface DataSource {
  stockHistory?(): Promise<StockHistoryJson>;
  /** Optional: live only (tests can leave them out). */
  weekend?(): Promise<WeekendJson>;
  history?(address: Address): Promise<HistoryJson>;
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
  // Base's public RPC rate-limits shared hosts like Vercel (HTTP 429), so every read falls back through other public
  // Base endpoints when the one before refuses.
  const rpcs = [opts.rpcUrl, "https://base-rpc.publicnode.com", "https://base.llamarpc.com", "https://base.drpc.org", "https://1rpc.io/base"];
  const client = createPublicClient({
    chain: base,
    transport: fallback(rpcs.map((url) => http(url))),
    batch: { multicall: true },
  });
  const historyClients = rpcs.map((url) => createPublicClient({ chain: base, transport: http(url, { retryCount: 1 }) }));
  const historyClient = createPublicClient({ chain: base, transport: fallback(rpcs.map((url) => http(url))) });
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
    // Value one unit now and N days ago at today's token counts. Chainlink NAV feeds price one token (multiplier
    // included), the same basis the basket's own nav() uses, so token amounts are the right weights.
    const unitReturn = (key: "p7" | "p30") => {
      let now = 0;
      let then = 0;
      for (const c of b.components) {
        const price = rows.find((r) => r.token.toLowerCase() === c.token.toLowerCase())?.price;
        const past = hist?.get(c.token.toLowerCase())?.[key];
        if (price === undefined || past === undefined) return undefined;
        const tokens = Number(c.unitAmount) / 1e8; // tokens per basket unit, 8 decimals
        now += tokens * price;
        then += tokens * past;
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

  /**
   * getRoundData for many rounds. A read that fails for a reason other than a revert (an RPC hiccup or rate limit) is
   * retried; if it still fails, this throws, so a gap never becomes an old price carried forward and cached.
   */
  async function roundsOf(feed: Address, ids: bigint[]) {
    const call = (id: bigint) => ({ address: feed, abi: aggregatorV3Abi, functionName: "getRoundData", args: [id] }) as const;
    const res = await historyClient.multicall({ allowFailure: true, contracts: ids.map(call) });
    const reverted = (e: unknown) =>
      e instanceof BaseError && !!e.walk((x) => x instanceof ContractFunctionRevertedError);
    for (let attempt = 1; ; attempt++) {
      const retry = res.flatMap((r, i) => (r.status === "failure" && !reverted(r.error) ? [i] : []));
      if (retry.length === 0) break;
      if (attempt > historyClients.length) {
        const why = (res[retry[0]!] as { error?: BaseError }).error?.shortMessage ?? "unknown";
        throw new Error(`${retry.length} rounds of ${feed} could not be read: ${why}`);
      }
      await new Promise((ok) => setTimeout(ok, 500 * attempt));
      // Each retry asks the next public RPC, in batches of 50.
      const rpc = historyClients[attempt % historyClients.length]!;
      for (let k = 0; k < retry.length; k += 50) {
        const part = retry.slice(k, k + 50);
        const again = await rpc
          .multicall({ allowFailure: true, contracts: part.map((i) => call(ids[i]!)) })
          .catch((e: unknown) => part.map(() => ({ status: "failure" as const, error: e as Error, result: undefined })));
        part.forEach((i, j) => (res[i] = again[j]!));
      }
    }
    return res;
  }

  /** Every round of a feed back to `since` (current phase only), oldest first. Multicall in batches. */
  async function feedRounds(feed: Address, since: number) {
    const [roundId] = await client.readContract({ address: feed, abi: aggregatorV3Abi, functionName: "latestRoundData" });
    const phase = roundId >> 64n;
    const agg = roundId & ((1n << 64n) - 1n);
    const out: { t: number; p: number }[] = [];
    for (let from = agg; from >= 1n; from -= 250n) {
      const ids: bigint[] = [];
      for (let k = 0n; k < 250n && from - k >= 1n; k++) ids.push((phase << 64n) | (from - k));
      const res = await roundsOf(feed, ids);
      let done = false;
      for (const r of res) {
        if (r.status !== "success") continue;
        const [, answer, , updatedAt] = r.result as readonly [bigint, bigint, bigint, bigint, bigint];
        const t = Number(updatedAt);
        if (t === 0) continue;
        if (t < since) {
          out.push({ t, p: Number(answer) / 1e8 }); // one round before the window, to price its start
          done = true;
          break;
        }
        out.push({ t, p: Number(answer) / 1e8 });
      }
      if (done) break;
    }
    return out.sort((a, b) => a.t - b.t);
  }

  const stockHistory = cached(60 * 60_000, async (): Promise<StockHistoryJson> => {
    const rows = await board();
    const step = 6 * 3600;
    const now = Math.floor(Date.now() / 1000);
    const from = Math.floor((now - 30 * DAY) / step) * step;
    // No catch: if a feed can't be read in full, keep serving the last good history rather than a wrong one.
    const series = await inTurns(rows, 3, (r) => feedRounds(r.feed, from));
    const n = Math.floor((now - from) / step) + 1;
    return {
      from,
      step,
      stocks: rows.map((r, i) => {
        const rounds = series[i]!;
        const prices: (number | null)[] = [];
        let k = 0;
        let last: number | null = null;
        for (let j = 0; j < n; j++) {
          const t = from + j * step;
          while (k < rounds.length && rounds[k]!.t <= t) last = rounds[k++]!.p;
          prices.push(last === null ? null : Number(last.toFixed(4)));
        }
        prices[n - 1] = r.price; // end on today's price
        return { symbol: r.symbol, token: r.token, prices };
      }),
    };
  });

  const basketHistory = cachedBy(60 * 60_000, async (address: Address): Promise<HistoryJson> => {
    const b = await basket(address);
    const now = Math.floor(Date.now() / 1000);
    const since = now - 30 * DAY;
    const series = await inTurns(b.components, 3, (c) => feedRounds(c.feed, since));
    const step = 6 * 3600;
    const points: { t: number; value: number }[] = [];
    for (let t = since; t <= now; t += step) {
      let value = 0;
      let ok = true;
      b.components.forEach((c, i) => {
        const rounds = series[i]!;
        let p: number | undefined;
        for (let k = rounds.length - 1; k >= 0; k--) if (rounds[k]!.t <= t) { p = rounds[k]!.p; break; }
        if (p === undefined) ok = false;
        else value += (Number(c.unitAmount) / 1e8) * p; // feeds price one token, like nav()
      });
      if (ok) points.push({ t, value: Number(value.toFixed(4)) });
    }
    if (points.length) points.push({ t: now, value: b.navPerUnit });
    return { basket: b.address, points };
  });

  const weekend = cached(30_000, async (): Promise<WeekendJson> => {
    const oracle = BASE_STOCKS_DEPLOYMENTS.bMAG7Oracle;
    const [b, rows, maxFeedAge, maxDeviationBps] = await Promise.all([
      basket(BASE_STOCKS_DEPLOYMENTS.bMAG7),
      board(),
      client.readContract({ address: oracle, abi: basketOracleAbi, functionName: "maxFeedAge" }),
      client.readContract({ address: oracle, abi: basketOracleAbi, functionName: "maxDeviationBps" }),
    ]);
    let oracle_: WeekendJson["oracle_"];
    try {
      const [usd, poolPriced] = await client.readContract({ address: oracle, abi: basketOracleAbi, functionName: "navPerUnit" });
      oracle_ = { ok: true, value: Number(usd) / 1e18, poolPriced: Number(poolPriced) };
    } catch (e) {
      const err = e as { cause?: { data?: { errorName?: string } }; shortMessage?: string };
      oracle_ = { ok: false, reason: err.cause?.data?.errorName ?? err.shortMessage ?? "reverted" };
    }
    const now = Date.now() / 1000;
    const age = Number(maxFeedAge);
    const dev = Number(maxDeviationBps);
    const components = b.components.map((c) => {
      const r = rows.find((x) => x.token.toLowerCase() === c.token.toLowerCase());
      const feedPrice = r?.price ?? 0;
      const updatedAt = Math.floor((r?.updatedAt ?? 0) / 1000);
      const marketPrice = c.marketPrice;
      const gapBps = bps(marketPrice, feedPrice);
      const fresh = now <= updatedAt + age;
      const source: "feed" | "pool" | "paused" = fresh
        ? "feed"
        : gapBps !== undefined && Math.abs(gapBps) <= dev
          ? "pool"
          : "paused";
      return { symbol: c.symbol, feedPrice, updatedAt, marketPrice, gapBps, source };
    });
    const feedsUpdatedAt = Math.min(...components.map((c) => c.updatedAt));
    return {
      basket: b.address,
      symbol: b.symbol,
      oracle,
      feedValue: b.navPerUnit,
      marketValue: b.market?.navPerUnit,
      feedsUpdatedAt,
      feedsTrustedUntil: feedsUpdatedAt + age,
      maxFeedAgeSeconds: age,
      maxDeviationBps: dev,
      oracle_,
      components,
    };
  });

  const baskets = cached(15_000, async () => {
    if (!opts.factory) return [];
    const addrs = await listBaskets(client, opts.factory);
    return Promise.all(addrs.map((a) => basket(a)));
  });

  return {
    weekend,
    stockHistory,
    history: basketHistory,
    board,
    stocks,
    baskets,
    basket,
    price,
    mag7: async () => mag7FromBoard(await board()),
  };
}

/** Map with at most `n` calls in flight, keeping order. */
async function inTurns<T, R>(items: T[], n: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]!);
      }
    }),
  );
  return out;
}
