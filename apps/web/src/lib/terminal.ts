import "server-only";
import { unstable_cache } from "next/cache";
import { createPublicClient, erc20Abi, fallback, http, type Address } from "viem";
import { base } from "viem/chains";
import { api, type BoardRow } from "@/lib/api";
import { LENS_ADDRESS, LENS_CODE, poolQuoteLensAbi } from "@/lib/poolQuoteLens";

/**
 * Data for the Terminal: what each stock's 24/7 pool charges against its NAV at real trade sizes, and which
 * Morpho loans backed by stock tokens sit closest to liquidation.
 */

const USDC: Address = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const STOCK_DECIMALS = 8;
/** Trade sizes quoted for every stock, in USD. */
export const SIZES = [100, 1_000, 10_000, 50_000] as const;
/** Below this much in the pool, a gap says more about the pool than the stock. */
export const THIN_USD = 25_000;

const client = createPublicClient({
  chain: base,
  transport: fallback([
    http(process.env.BASE_RPC_URL ?? process.env.NEXT_PUBLIC_BASE_RPC_URL),
    http("https://base-rpc.publicnode.com"),
    http("https://mainnet.base.org"),
  ]),
});

export interface Quote {
  size: number;
  /** USD paid per token when buying `size` dollars' worth; undefined if the pool can't fill it. */
  buy?: number;
  /** USD received per token when selling `size` dollars' worth (at NAV). */
  sell?: number;
}

export interface GapRow {
  symbol: string;
  token: Address;
  pool: Address;
  nav: number;
  navUpdatedAt: number;
  navStale: boolean;
  /** 30-minute pool TWAP. */
  market: number;
  /** (market - nav) / nav. */
  gap: number;
  /** USDC plus stock in the pool, at NAV. */
  liquidityUsd: number;
  quotes: Quote[];
  return7d?: number;
}

async function readGaps(): Promise<{ rows: GapRow[]; at: number }> {
  const board = (await api.board()).filter(
    (r): r is BoardRow & { pool: Address; marketPrice: number } => !!r.pool && r.marketPrice !== undefined,
  );
  const balances = await client.multicall({
    allowFailure: true,
    contracts: board.flatMap((r) => [
      { address: USDC, abi: erc20Abi, functionName: "balanceOf", args: [r.pool] } as const,
      { address: r.token, abi: erc20Abi, functionName: "balanceOf", args: [r.pool] } as const,
    ]),
  });

  // Every size, both ways, for every stock: one eth_call with the lens dropped in by state override.
  const legs = board.flatMap((r) =>
    SIZES.flatMap((size) => [
      { pool: r.pool, tokenIn: USDC, amountIn: BigInt(size) * 10n ** 6n },
      {
        pool: r.pool,
        tokenIn: r.token,
        amountIn: BigInt(Math.round((size / r.price) * 10 ** STOCK_DECIMALS)),
      },
    ]),
  );
  const { result } = await client.simulateContract({
    address: LENS_ADDRESS,
    abi: poolQuoteLensAbi,
    functionName: "quoteMany",
    args: [legs.map((l) => l.pool), legs.map((l) => l.tokenIn), legs.map((l) => l.amountIn)],
    stateOverride: [{ address: LENS_ADDRESS, code: LENS_CODE }],
    gas: 400_000_000n,
  });
  const [usedIn, out] = result;

  let k = 0;
  const rows = board.map((r, i) => {
    const usdc = balances[2 * i]?.status === "success" ? Number(balances[2 * i]!.result) / 1e6 : 0;
    const stock =
      balances[2 * i + 1]?.status === "success" ? Number(balances[2 * i + 1]!.result) / 10 ** STOCK_DECIMALS : 0;
    const quotes = SIZES.map((size) => {
      const b = k++;
      const s = k++;
      const full = (j: number) => usedIn[j] === legs[j]!.amountIn && out[j]! > 0n;
      return {
        size,
        buy: full(b) ? size / (Number(out[b]) / 10 ** STOCK_DECIMALS) : undefined,
        sell: full(s) ? Number(out[s]) / 1e6 / (Number(legs[s]!.amountIn) / 10 ** STOCK_DECIMALS) : undefined,
      };
    });
    return {
      symbol: r.symbol,
      token: r.token,
      pool: r.pool,
      nav: r.price,
      navUpdatedAt: r.updatedAt,
      navStale: r.stale,
      market: r.marketPrice,
      gap: r.marketPrice / r.price - 1,
      liquidityUsd: usdc + stock * r.price,
      quotes,
      return7d: r.return7d,
    };
  });
  return { rows, at: Date.now() };
}

export const getGaps = unstable_cache(readGaps, ["terminal-gaps-v1"], { revalidate: 60 });

/* ------------------------------------------------------------------------------------------------------------ */

const MORPHO_API = "https://api.morpho.org/graphql";
const MORPHO_APP = "https://app.morpho.org/base/market/";

export interface RadarMarket {
  id: string;
  symbol: string;
  lltv: number;
  collateralUsd: number;
  borrowUsd: number;
  supplyUsd: number;
  url: string;
}

export interface Loan {
  user: Address;
  market: string;
  symbol: string;
  lltv: number;
  collateralUsd: number;
  borrowUsd: number;
  /** Morpho's health factor: below 1 the loan can be liquidated. */
  health: number;
  /** How far the collateral can fall before liquidation, as a fraction. */
  cushion: number;
  /** Collateral price now, and the price at which it liquidates (USD per token). */
  price: number;
  liqPrice: number;
}

async function gql<T>(query: string, variables: Record<string, unknown>): Promise<T> {
  const res = await fetch(MORPHO_API, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ query, variables }),
    cache: "no-store",
  });
  const json = (await res.json()) as { data?: T; errors?: { message: string }[] };
  if (!json.data) throw new Error(`Morpho API: ${json.errors?.[0]?.message ?? res.status}`);
  return json.data;
}

async function readRadar(): Promise<{ markets: RadarMarket[]; loans: Loan[]; at: number }> {
  const [board, baskets] = await Promise.all([api.board(), api.baskets().catch(() => [])]);
  const collateral = [...board.map((r) => r.token), ...baskets.map((b) => b.address)];

  const { markets } = await gql<{
    markets: {
      items: {
        marketId: string;
        lltv: string;
        collateralAsset: { symbol: string };
        state: { collateralAssetsUsd: number | null; borrowAssetsUsd: number | null; supplyAssetsUsd: number | null };
      }[];
    };
  }>(
    `query($c:[String!]){ markets(first: 500, where:{chainId_in:[8453], collateralAssetAddress_in:$c}) {
      items { marketId lltv collateralAsset{symbol} state{collateralAssetsUsd borrowAssetsUsd supplyAssetsUsd} } } }`,
    { c: collateral },
  );
  const live = markets.items
    .map((m) => ({
      id: m.marketId,
      symbol: m.collateralAsset.symbol,
      lltv: Number(m.lltv) / 1e18,
      collateralUsd: m.state.collateralAssetsUsd ?? 0,
      borrowUsd: m.state.borrowAssetsUsd ?? 0,
      supplyUsd: m.state.supplyAssetsUsd ?? 0,
      url: MORPHO_APP + m.marketId,
    }))
    // Dust and empty test markets add noise, not signal.
    .filter((m) => m.collateralUsd >= 1 || m.borrowUsd >= 1)
    .sort((a, b) => b.collateralUsd - a.collateralUsd);
  if (live.length === 0) return { markets: [], loans: [], at: Date.now() };

  const loans: Loan[] = [];
  for (let skip = 0; skip < 5_000; skip += 1_000) {
    const { marketPositions } = await gql<{
      marketPositions: {
        items: {
          user: { address: Address };
          healthFactor: number | null;
          market: { marketId: string; lltv: string; collateralAsset: { symbol: string; decimals: number } };
          state: { collateral: number; collateralUsd: number | null; borrowAssetsUsd: number | null };
        }[];
      };
    }>(
      `query($m:[String!],$skip:Int){ marketPositions(first: 1000, skip:$skip, orderBy: BorrowShares, orderDirection: Desc,
        where:{chainId_in:[8453], marketUniqueKey_in:$m}) { items { user{address} healthFactor
        market{marketId lltv collateralAsset{symbol decimals}} state{collateral collateralUsd borrowAssetsUsd} } } }`,
      { m: live.map((m) => m.id), skip },
    );
    let lenders = false;
    for (const p of marketPositions.items) {
      const borrowUsd = p.state.borrowAssetsUsd ?? 0;
      // Sorted by borrow shares, so once one position owes nothing, none after it does either.
      if (borrowUsd === 0) lenders = true;
      const collateralUsd = p.state.collateralUsd ?? 0;
      const tokens = Number(p.state.collateral) / 10 ** p.market.collateralAsset.decimals;
      if (borrowUsd < 0.01 || tokens <= 0 || p.healthFactor == null) continue;
      const price = collateralUsd / tokens;
      loans.push({
        user: p.user.address,
        market: p.market.marketId,
        symbol: p.market.collateralAsset.symbol,
        lltv: Number(p.market.lltv) / 1e18,
        collateralUsd,
        borrowUsd,
        health: p.healthFactor,
        cushion: 1 - 1 / p.healthFactor,
        price,
        liqPrice: price / p.healthFactor,
      });
    }
    if (lenders || marketPositions.items.length < 1_000) break;
  }
  loans.sort((a, b) => a.health - b.health);
  return { markets: live, loans, at: Date.now() };
}

export const getRadar = unstable_cache(readRadar, ["terminal-radar-v1"], { revalidate: 120 });
