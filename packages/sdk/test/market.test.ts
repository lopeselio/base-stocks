import { describe, expect, it } from "vitest";
import { basketPools, meanTick, poolFor, tickToPrice, usdPerTokenAtTick, withSlippage } from "../src/index.js";

describe("pool price math", () => {
  it("tickToPrice is 1.0001^tick", () => {
    expect(tickToPrice(0)).toBe(1);
    expect(tickToPrice(6932)).toBeCloseTo(2.0000363, 6);
    expect(tickToPrice(-6932)).toBeCloseTo(0.4999909, 6);
  });

  it("prices a stock that is token1 against USDC token0 (the live layout)", () => {
    // $180 stock, 8 decimals, USDC 6 decimals: raw stock per raw USDC = 1e8 / (180 * 1e6)
    const tick = Math.round(Math.log(1e8 / (180 * 1e6)) / Math.log(1.0001));
    expect(usdPerTokenAtTick(tick, false)).toBeCloseTo(180, 0);
  });

  it("prices a stock that is token0", () => {
    const tick = Math.round(Math.log((180 * 1e6) / 1e8) / Math.log(1.0001));
    expect(usdPerTokenAtTick(tick, true)).toBeCloseTo(180, 0);
  });

  it("meanTick rounds toward negative infinity like the Solidity lib", () => {
    expect(meanTick(0n, 3000n, 1000)).toBe(3);
    expect(meanTick(0n, -3001n, 1000)).toBe(-4);
    expect(meanTick(0n, -3000n, 1000)).toBe(-3);
  });

  it("withSlippage rounds max up and min down", () => {
    expect(withSlippage(10_000n, 100, "max")).toBe(10_100n);
    expect(withSlippage(1n, 100, "max")).toBe(2n);
    expect(withSlippage(10_000n, 100, "min")).toBe(9_900n);
  });

  it("knows the Mag7 pools and fails loudly on unknown components", () => {
    expect(poolFor("NVDAc")).toBe("0xF668e21993f0ACd7ab00BB1cFbAeD0df28A3C8EC");
    expect(() =>
      basketPools({ components: [{ token: "0x0000000000000000000000000000000000000001", symbol: "X" } as never] }),
    ).toThrow(/no known USDC pool/);
  });
});

describe("choosePrice", () => {
  const feed = (stale: boolean) => ({ feed: "0xf", answer: 100_00000000n, updatedAt: new Date(0), ageSeconds: 0, stale }) as const;
  const pool = (liquidity: bigint) =>
    ({ pool: "0xp", token: "0xt", spotUsd: 99, twapUsd: 101, twapSeconds: 1800, liquidity }) as const;

  it("prefers a fresh feed, then a liquid pool, then a frozen feed", async () => {
    const { choosePrice } = await import("../src/index.js");
    expect(choosePrice(feed(false), pool(1n))).toEqual({ usd: 100, source: "feed" });
    expect(choosePrice(feed(true), pool(1n))).toEqual({ usd: 101, source: "pool" });
    expect(choosePrice(undefined, pool(1n))).toEqual({ usd: 101, source: "pool" });
    expect(choosePrice(feed(true), pool(0n))).toEqual({ usd: 100, source: "stale-feed" });
    expect(choosePrice(undefined, pool(0n))).toEqual({ source: "none" });
  });
});

describe("guardPrice", () => {
  const now = 1_800_000_000;
  const feed = (usd: number, ageSeconds: number) =>
    ({ feed: "0xf", answer: BigInt(Math.round(usd * 1e8)), updatedAt: new Date((now - ageSeconds) * 1000), ageSeconds, stale: false }) as const;
  const pool = (twapUsd: number, liquidity = 10n) =>
    ({ pool: "0xp", token: "0xt", spotUsd: twapUsd, twapUsd, twapSeconds: 1800, liquidity }) as const;

  it("uses a fresh feed", async () => {
    const { guardPrice } = await import("../src/index.js");
    expect(guardPrice(feed(195, 60), pool(200), {}, now)).toEqual({ usd: 195, source: "feed" });
  });

  it("uses the pool on weekends inside the band and throws outside it", async () => {
    const { guardPrice, UnsafePriceError } = await import("../src/index.js");
    expect(guardPrice(feed(195, 2 * 86400), pool(200), {}, now)).toEqual({ usd: 200, source: "pool" });
    expect(() => guardPrice(feed(150, 2 * 86400), pool(200), {}, now)).toThrow(UnsafePriceError);
  });

  it("refuses thin pools and pool-only prices unless allowed", async () => {
    const { guardPrice } = await import("../src/index.js");
    expect(() => guardPrice(feed(195, 2 * 86400), pool(200, 0n), {}, now)).toThrow(/no liquid pool/);
    expect(() => guardPrice(undefined, pool(200), {}, now)).toThrow(/allowPoolOnly/);
    expect(guardPrice(undefined, pool(200), { allowPoolOnly: true }, now).source).toBe("pool");
  });
});
