import { type Address, type PublicClient, zeroAddress } from "viem";
import { clFactoryAbi, clPoolAbi } from "./abi/aerodrome.js";
import { basketZapAbi } from "./abi/zap.js";
import type { BasketState } from "./basket.js";
import { AERODROME_CL_FACTORY, KNOWN_STOCKS, STOCK_DECIMALS, USDC, USDC_DECIMALS } from "./constants.js";
import { type FeedPrice, type StocksClient, feedFor, readFeedPrice } from "./onchain.js";

/**
 * Market prices from Aerodrome Slipstream stock/USDC pools.
 *
 * Coinbase NAV feeds cover only a handful of the ~490 stocks and freeze from Friday close to Sunday
 * evening. Pools trade 24/7, so a TWAP gives a price for every pooled stock and a live weekend price
 * for the rest. A pool price is a MARKET price: it can trade at a premium or discount to the NAV,
 * especially off-hours. USDC is assumed to be worth $1.
 */

export const DEFAULT_TWAP_SECONDS = 30 * 60;
/** Tick spacings Slipstream uses, most common for stock pools first. */
export const CL_TICK_SPACINGS = [10, 1, 50, 100, 200, 2000] as const;

/** 1.0001^tick: raw token1 per raw token0. Float precision is plenty for display and quoting. */
export function tickToPrice(tick: number): number {
  return Math.pow(1.0001, tick);
}

/** USD per ONE whole `token` at `tick`, for a token/USDC pool. */
export function usdPerTokenAtTick(
  tick: number,
  tokenIsToken0: boolean,
  tokenDecimals = STOCK_DECIMALS,
  quoteDecimals = USDC_DECIMALS,
): number {
  const p = tickToPrice(tick); // raw token1 per raw token0
  const rawQuotePerRawToken = tokenIsToken0 ? p : 1 / p;
  return rawQuotePerRawToken * 10 ** (tokenDecimals - quoteDecimals);
}

/** Mean tick from two tick cumulatives, rounded toward negative infinity (as in the Solidity lib). */
export function meanTick(cumulativeThen: bigint, cumulativeNow: bigint, seconds: number): number {
  const delta = cumulativeNow - cumulativeThen;
  const s = BigInt(seconds);
  let t = delta / s;
  if (delta < 0n && delta % s !== 0n) t -= 1n;
  return Number(t);
}

export interface PoolPrice {
  pool: Address;
  token: Address;
  /** USD per whole token at the current tick (manipulable within a block; display only). */
  spotUsd: number;
  /** USD per whole token, time-weighted over `twapSeconds`. Undefined if the pool's history is too short. */
  twapUsd?: number;
  twapSeconds: number;
  /** In-range liquidity. 0 means the pool can't fill any trade at the current price. */
  liquidity: bigint;
}

/** Spot and TWAP price of `token` in a token/USDC Slipstream pool. */
export async function readPoolPrice(
  client: StocksClient,
  pool: Address,
  token: Address,
  opts: { twapSeconds?: number } = {},
): Promise<PoolPrice> {
  const twapSeconds = opts.twapSeconds ?? DEFAULT_TWAP_SECONDS;
  const c = { address: pool, abi: clPoolAbi } as const;
  const [token0, slot0, liquidity, observed] = await client.multicall({
    allowFailure: true,
    contracts: [
      { ...c, functionName: "token0" },
      { ...c, functionName: "slot0" },
      { ...c, functionName: "liquidity" },
      { ...c, functionName: "observe", args: [[twapSeconds, 0]] },
    ],
  });
  if (token0.status !== "success" || slot0.status !== "success" || liquidity.status !== "success") {
    throw new Error(`readPoolPrice: ${pool} is not a readable Slipstream pool`);
  }
  const isToken0 = (token0.result as Address).toLowerCase() === token.toLowerCase();
  const spotUsd = usdPerTokenAtTick(Number(slot0.result[1]), isToken0);
  let twapUsd: number | undefined;
  if (observed.status === "success") {
    const [cums] = observed.result as readonly [readonly bigint[], readonly bigint[]];
    twapUsd = usdPerTokenAtTick(meanTick(cums[0]!, cums[1]!, twapSeconds), isToken0);
  }
  return { pool, token, spotUsd, twapUsd, twapSeconds, liquidity: liquidity.result as bigint };
}

/** Known stock/USDC pool for a token or symbol (from KNOWN_STOCKS). */
export function poolFor(tokenOrSymbol: string): Address | undefined {
  const k = tokenOrSymbol.toLowerCase();
  return KNOWN_STOCKS.find((s) => s.token.toLowerCase() === k || s.symbol.toLowerCase() === k)?.pool;
}

/**
 * Find the deepest token/USDC Slipstream pool for any stock by asking the factory for every tick
 * spacing. Returns undefined if none has in-range liquidity.
 */
export async function findUsdcPool(client: StocksClient, token: Address): Promise<Address | undefined> {
  const pools = await client.multicall({
    allowFailure: true,
    contracts: CL_TICK_SPACINGS.map(
      (ts) =>
        ({ address: AERODROME_CL_FACTORY, abi: clFactoryAbi, functionName: "getPool", args: [token, USDC, ts] }) as const,
    ),
  });
  const found = pools
    .map((r) => (r.status === "success" ? (r.result as Address) : zeroAddress))
    .filter((p) => p !== zeroAddress);
  if (found.length === 0) return undefined;
  const liq = await client.multicall({
    allowFailure: true,
    contracts: found.map((p) => ({ address: p, abi: clPoolAbi, functionName: "liquidity" }) as const),
  });
  let best: Address | undefined;
  let bestLiq = 0n;
  found.forEach((p, i) => {
    const l = liq[i]?.status === "success" ? (liq[i]!.result as bigint) : 0n;
    if (l > bestLiq) [best, bestLiq] = [p, l];
  });
  return best;
}

export interface BasketMarket {
  /** USD per 1 basket unit (1e18) from pool TWAPs. Undefined if any component has no pool price. */
  marketNavPerUnit?: number;
  /** USD per 1 basket unit from the onchain `nav()` (Chainlink, may be frozen off-hours). */
  feedNavPerUnit: number;
  /** (market - feed) / feed in basis points. Positive = basket trades at a premium to its feeds. */
  premiumBps?: number;
  components: { token: Address; symbol: string; pool?: Address; twapUsd?: number }[];
}

/**
 * Value a basket at market (pool TWAPs) next to its feed NAV. On weekends the feed NAV is Friday's
 * close while the market value keeps moving: the difference is the weekend premium or discount.
 * `pools` defaults to KNOWN_STOCKS pools, then the factory.
 */
export async function readBasketMarket(
  client: StocksClient,
  basket: BasketState,
  opts: { pools?: (Address | undefined)[]; twapSeconds?: number } = {},
): Promise<BasketMarket> {
  const pools = await Promise.all(
    basket.components.map(async (c, i) => opts.pools?.[i] ?? poolFor(c.token) ?? (await findUsdcPool(client, c.token))),
  );
  const prices = await Promise.all(
    basket.components.map((c, i) =>
      pools[i] ? readPoolPrice(client, pools[i]!, c.token, { twapSeconds: opts.twapSeconds }).catch(() => undefined) : undefined,
    ),
  );
  const components = basket.components.map((c, i) => ({
    token: c.token,
    symbol: c.symbol,
    pool: pools[i],
    twapUsd: prices[i]?.twapUsd,
  }));
  const feedNavPerUnit = Number(basket.navPerUnit) / 1e18;
  const complete = components.every((c) => c.twapUsd !== undefined);
  const marketNavPerUnit = complete
    ? basket.components.reduce((sum, c, i) => sum + (Number(c.unitAmount) / 10 ** STOCK_DECIMALS) * components[i]!.twapUsd!, 0)
    : undefined;
  const premiumBps =
    marketNavPerUnit !== undefined && feedNavPerUnit > 0
      ? Math.round(((marketNavPerUnit - feedNavPerUnit) / feedNavPerUnit) * 10_000)
      : undefined;
  return { marketNavPerUnit, feedNavPerUnit, premiumBps, components };
}

// ------------------------------------------------------------------ zap (buy / sell baskets with USDC)

/** `quoteMint` and `quoteRedeem` are not view functions: they are simulated with eth_call. */
export type SimulateClient = Pick<PublicClient, "simulateContract">;

/** Pools for each basket component, in component order. Throws if a component has no known pool. */
export function basketPools(basket: Pick<BasketState, "components">): Address[] {
  return basket.components.map((c) => {
    const p = poolFor(c.token);
    if (!p) throw new Error(`no known USDC pool for ${c.symbol} (${c.token}); pass pools explicitly`);
    return p;
  });
}

/** USDC (6 decimals) needed to buy `units` basket units through BasketZap. */
export async function quoteZapMint(
  client: SimulateClient,
  zap: Address,
  basket: Address,
  units: bigint,
  pools: Address[],
): Promise<{ usdcIn: bigint; perComponent: readonly bigint[] }> {
  const { result } = await client.simulateContract({
    address: zap,
    abi: basketZapAbi,
    functionName: "quoteMint",
    args: [basket, units, pools],
  });
  return { usdcIn: result[0], perComponent: result[1] };
}

/** USDC (6 decimals) received for selling `units` basket units through BasketZap. */
export async function quoteZapRedeem(
  client: SimulateClient,
  zap: Address,
  basket: Address,
  units: bigint,
  pools: Address[],
): Promise<{ usdcOut: bigint; perComponent: readonly bigint[] }> {
  const { result } = await client.simulateContract({
    address: zap,
    abi: basketZapAbi,
    functionName: "quoteRedeem",
    args: [basket, units, pools],
  });
  return { usdcOut: result[0], perComponent: result[1] };
}

/** Apply slippage: `bps` = 100 means 1%. Rounds in the user's favour of safety. */
export function withSlippage(amount: bigint, bps: number, direction: "max" | "min"): bigint {
  const b = BigInt(Math.round(bps));
  return direction === "max" ? (amount * (10_000n + b) + 9_999n) / 10_000n : (amount * (10_000n - b)) / 10_000n;
}

// ------------------------------------------------------------------ best price for any stock

export interface StockPrice {
  token: Address;
  /** USD per whole token from the best available source. Undefined when nothing prices it. */
  usd?: number;
  /** fresh NAV feed > pool TWAP > frozen NAV feed. */
  source: "feed" | "pool" | "stale-feed" | "none";
  feed?: FeedPrice;
  pool?: PoolPrice;
}

/** Pick the best price: a fresh NAV feed, else a pool TWAP with in-range liquidity, else a stale feed. */
export function choosePrice(feed?: FeedPrice, pool?: PoolPrice): Pick<StockPrice, "usd" | "source"> {
  if (feed && !feed.stale) return { usd: Number(feed.answer) / 1e8, source: "feed" };
  if (pool?.twapUsd !== undefined && pool.liquidity > 0n) return { usd: pool.twapUsd, source: "pool" };
  if (feed) return { usd: Number(feed.answer) / 1e8, source: "stale-feed" };
  return { source: "none" };
}

/**
 * Price any tokenized stock: its NAV feed (KNOWN_STOCKS or `loadNavFeeds`) and its deepest USDC pool,
 * combined with `choosePrice`. Works for the hundreds of stocks without a feed, and on weekends.
 */
export async function readStockPrice(
  client: StocksClient,
  token: Address,
  opts: { maxAgeSeconds?: number; twapSeconds?: number } = {},
): Promise<StockPrice> {
  const feedAddr = feedFor(token);
  const [feed, poolAddr] = await Promise.all([
    feedAddr ? readFeedPrice(client, feedAddr, { maxAgeSeconds: opts.maxAgeSeconds }).catch(() => undefined) : undefined,
    poolFor(token) ?? findUsdcPool(client, token).catch(() => undefined),
  ]);
  const pool = poolAddr
    ? await readPoolPrice(client, poolAddr, token, { twapSeconds: opts.twapSeconds }).catch(() => undefined)
    : undefined;
  return { token, feed, pool, ...choosePrice(feed, pool) };
}

// ------------------------------------------------------------------ weekend guard (mirrors GuardedPriceLib)

export interface GuardParams {
  /** Feed older than this counts as frozen. Default 26h (24h heartbeat + slack). */
  maxFeedAgeSeconds?: number;
  /** Max |pool - last feed| / last feed, in bps, while the feed is frozen. Default 1000 (10%). */
  maxDeviationBps?: number;
  /** Minimum in-range liquidity to trust a pool. Default 1. */
  minLiquidity?: bigint;
  /** Accept a pool price for stocks with no feed at all (no band check possible). Default false. */
  allowPoolOnly?: boolean;
}

export class UnsafePriceError extends Error {
  constructor(
    message: string,
    readonly reason: "no-safe-price" | "out-of-band",
  ) {
    super(message);
    this.name = "UnsafePriceError";
  }
}

/**
 * The same decision GuardedPriceLib makes onchain: a fresh feed; else the pool TWAP if it is liquid and
 * within `maxDeviationBps` of the last feed value; else throw. Use it wherever money moves on the
 * answer (lending, liquidations, settlement). `choosePrice` is for display.
 */
export function guardPrice(
  feed: FeedPrice | undefined,
  pool: PoolPrice | undefined,
  opts: GuardParams = {},
  now = Math.floor(Date.now() / 1000),
): { usd: number; source: "feed" | "pool" } {
  const maxAge = opts.maxFeedAgeSeconds ?? 26 * 60 * 60;
  const band = (opts.maxDeviationBps ?? 1000) / 10_000;
  const feedUsd = feed ? Number(feed.answer) / 1e8 : undefined;
  if (feed && feedUsd! > 0 && now - Math.floor(feed.updatedAt.getTime() / 1000) <= maxAge) {
    return { usd: feedUsd!, source: "feed" };
  }
  const poolOk =
    pool?.twapUsd !== undefined && pool.liquidity > 0n && pool.liquidity >= (opts.minLiquidity ?? 1n);
  if (!poolOk) throw new UnsafePriceError("no fresh feed and no liquid pool", "no-safe-price");
  if (feedUsd !== undefined && feedUsd > 0) {
    if (Math.abs(pool!.twapUsd! - feedUsd) > feedUsd * band) {
      throw new UnsafePriceError(
        `pool ${pool!.twapUsd!.toFixed(4)} is more than ${band * 100}% from the last NAV ${feedUsd.toFixed(4)}`,
        "out-of-band",
      );
    }
  } else if (!opts.allowPoolOnly) {
    throw new UnsafePriceError("no feed; pass allowPoolOnly to accept a pool-only price", "no-safe-price");
  }
  return { usd: pool!.twapUsd!, source: "pool" };
}
