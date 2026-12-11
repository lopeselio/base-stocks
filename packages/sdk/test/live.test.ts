/** Hits Base mainnet + api.coinbase.com. Run with: LIVE=1 pnpm test */
import { createPublicClient, http } from "viem";
import { base } from "viem/chains";
import { describe, expect, it } from "vitest";
import { KNOWN_STOCKS, StocksApi, WAD, readFeedPrice, readPortfolio, readStock } from "../src/index.js";

const client = createPublicClient({ chain: base, transport: http(process.env.BASE_RPC_URL) });
const GOOGL = KNOWN_STOCKS.find((s) => s.symbol === "GOOGLc")!;

describe.skipIf(!process.env.LIVE)("live: Base mainnet", () => {
  it("reads GOOGLc state", async () => {
    const s = await readStock(client, GOOGL.token);
    expect(s.symbol).toBe("GOOGLc");
    expect(s.decimals).toBe(8);
    expect(s.multiplier).toBeGreaterThanOrEqual(WAD);
  });

  it("feed price matches API nav_price", async () => {
    const [p, list] = await Promise.all([readFeedPrice(client, GOOGL.feed), new StocksApi().listStocks()]);
    const listing = list.find((s) => s.symbol === "GOOGLc")!;
    expect(Number(p.answer) / 1e8).toBeCloseTo(listing.navPrice!, 2);
  });

  it("lists all stocks across pages", async () => {
    const list = await new StocksApi().listStocks();
    expect(list.length).toBeGreaterThan(100);
  });

  it("reads a portfolio for the supply manager (likely empty) without throwing", async () => {
    const pos = await readPortfolio(client, "0xD1Ca4dAcdf3231011D175351f1f02D15C7c5664C", { includeZero: true });
    expect(pos.length).toBe(KNOWN_STOCKS.length);
  });
});

describe.skipIf(!process.env.LIVE)("live: Aerodrome pools and NAV feeds", () => {
  it("NVDAc pool TWAP is within 5% of its NAV feed", async () => {
    const { readPoolPrice, KNOWN_STOCKS: S } = await import("../src/index.js");
    const nvda = S.find((s) => s.symbol === "NVDAc")!;
    const [pool, feed] = await Promise.all([readPoolPrice(client, nvda.pool!, nvda.token), readFeedPrice(client, nvda.feed)]);
    expect(pool.liquidity).toBeGreaterThan(0n);
    const nav = Number(feed.answer) / 1e8;
    expect(Math.abs(pool.twapUsd! - nav) / nav).toBeLessThan(0.05);
  });

  it("finds the deepest pool through the factory", async () => {
    const { findUsdcPool } = await import("../src/index.js");
    const nvda = KNOWN_STOCKS.find((s) => s.symbol === "NVDAc")!;
    expect((await findUsdcPool(client, nvda.token))?.toLowerCase()).toBe(nvda.pool!.toLowerCase());
  });

  it("values bMAG7 at market next to its feed NAV", async () => {
    const { readBasket, readBasketMarket, BASE_STOCKS_DEPLOYMENTS } = await import("../src/index.js");
    const b = await readBasket(client, BASE_STOCKS_DEPLOYMENTS.bMAG7);
    const m = await readBasketMarket(client, b);
    expect(m.marketNavPerUnit).toBeGreaterThan(50);
    expect(Math.abs(m.premiumBps!)).toBeLessThan(500);
  });

  it("loads NAV feeds from the API, including the built-in ones", async () => {
    const { loadNavFeeds, feedFor } = await import("../src/index.js");
    const feeds = await loadNavFeeds();
    expect(feeds.size).toBeGreaterThanOrEqual(KNOWN_STOCKS.length);
    for (const s of KNOWN_STOCKS) expect(feedFor(s.token)?.toLowerCase()).toBe(s.feed.toLowerCase());
  });
});

describe.skipIf(!process.env.LIVE)("live: feed history", () => {
  it("readFeedPriceAt returns the last round at or before the timestamp", async () => {
    const { readFeedPriceAt, aggregatorV3Abi } = await import("../src/index.js");
    const nvda = KNOWN_STOCKS.find((s) => s.symbol === "NVDAc")!;
    const t = Math.floor(Date.now() / 1000) - 7 * 86400;
    const at = await readFeedPriceAt(client, nvda.feed, t);
    expect(at).toBeDefined();
    expect(at!.updatedAt.getTime() / 1000).toBeLessThanOrEqual(t);
    // The next round must be after t, so `at` really is the last one before it.
    const [, , , nextAt] = await client.readContract({
      address: nvda.feed,
      abi: aggregatorV3Abi,
      functionName: "getRoundData",
      args: [at!.roundId + 1n],
    });
    expect(Number(nextAt)).toBeGreaterThan(t);
  }, 60_000);

  it("returns undefined before the current phase began", async () => {
    const { readFeedPriceAt } = await import("../src/index.js");
    const nvda = KNOWN_STOCKS.find((s) => s.symbol === "NVDAc")!;
    expect(await readFeedPriceAt(client, nvda.feed, 1_600_000_000)).toBeUndefined();
  }, 60_000);
});
