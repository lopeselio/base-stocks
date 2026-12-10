import type { Address } from "viem";

export const BASE_CHAIN_ID = 8453;
export const WAD = 10n ** 18n;
/** All Coinbase tokenized stocks use 8 decimals (verified onchain). */
export const STOCK_DECIMALS = 8;
export const FEED_DECIMALS = 8;

export const COINBASE_STOCKS_API = "https://api.coinbase.com/v1/tokenized-stocks";

/** Protocol contracts on Base mainnet, from GET /v1/tokenized-stocks/chains. */
export const BASE_STOCKS_CONTRACTS = {
  policyRegistry: "0x8453000000000000000000000000000000000002",
  tokenSupplyManager: "0xD1Ca4dAcdf3231011D175351f1f02D15C7c5664C",
  tokenFactory: "0x4bA3E29E254F25E94E61C4c9d67b37027331534D",
  onchainRegistry: "0x3f3E8cf41cdd3b1D118c16471aB0113DfDDd5CaD",
} as const satisfies Record<string, Address>;

/** Native USDC on Base. */
export const USDC: Address = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
export const USDC_DECIMALS = 6;

/** Aerodrome Slipstream factory that holds the stock/USDC pools (verified onchain, 2026-12). */
export const AERODROME_CL_FACTORY: Address = "0x9CB220581b91b0C83223012FE69688b92aD07a76";

/** Contracts deployed from this repo on Base mainnet. See docs/deployments.md. */
export const BASE_STOCKS_DEPLOYMENTS = {
  basketFactory: "0x370EC470Da0294f938c5eA11Ddf3F69Dac575021",
  bMAG7: "0xaBf06F7e25E1cAbDB9D25FB80aAcD6D3d25eD0BF",
  /** Buy/sell any StockBasket with USDC via Aerodrome Slipstream. */
  basketZap: "0xE0Ac3EAc27f9AB89f28c14b6B0a7329B7Dc398a1",
  /** Guarded bMAG7 / USD price (Chainlink AggregatorV3 + Morpho Blue `price()`). */
  bMAG7Oracle: "0x896eAb049D3Fba66bf0d4651A42dFe8A779C21E4",
} as const satisfies Record<string, Address>;

/** Morpho Blue on Base and the bMAG7 / USDC market (62.5% LLTV, AdaptiveCurveIRM, BasketOracle). */
export const MORPHO_BLUE: Address = "0xBBBBBbbBBb9cC5e90e3b3Af64bdAF62C37EEFFCb";
export const BMAG7_MORPHO_MARKET_ID = "0x67df8168c3e814dccb91efa9f89ce3c0351b810d8625b06d09e1ace24c2f45ae" as const;

export interface KnownStock {
  symbol: string;
  token: Address;
  /** Chainlink "Coinbase <TICKER>" total-return feed. */
  feed: Address;
  /** Deepest Aerodrome Slipstream <TICKER>/USDC pool (tick spacing 10), if any. */
  pool?: Address;
}

/**
 * Stocks with a Chainlink feed and a USDC pool on Base (2026-12). For the full, current feed list
 * use `loadNavFeeds()`, which reads GET /v1/tokenized-stocks/nav-feeds.
 */
export const KNOWN_STOCKS: readonly KnownStock[] = [
  { symbol: "AAPLc", token: "0xb200000000000000000000C2e324d24d7eEcd1fb", feed: "0x787f13dEa48Db0897CbCDD985de77809D837F988" , pool: "0xF5FCB9CDAFcE67d50AfEf298F88E709d2B946BA6" },
  { symbol: "AMZNc", token: "0xb200000000000000000000d9192b6B456483C2E8", feed: "0x06A8E4b3aBB3B7543d8396FB2B763d22820cB295" , pool: "0x532e0F46d1e528507FC9454d5847C231f23bDDf6" },
  { symbol: "GOOGLc", token: "0xb2000000000000000000002D0BA3164cc74f58B7", feed: "0x5bF49E0ffA937CE2FfF033c739aD7C634c4D34F2" , pool: "0x16c70F04C3080a127486Cdf5a4C33c066bBF47C3" },
  { symbol: "METAc", token: "0xb2000000000000000000008bC8786B856E61707C", feed: "0x6526aE6797A76123638b863AeE4dD27Ba4E4b27D" , pool: "0xd072410fa13D242e1d53721Bcf7AF02e3455DC96" },
  { symbol: "MSFTc", token: "0xB200000000000000000000Ab99cFa739E253872B", feed: "0xeB10A6c9aa7E537aEd766C08c35Dae35B321b18c" , pool: "0x2740C0faAb738F6e346e545fDE02aEF9B1A01ee7" },
  { symbol: "MSTRc", token: "0xb2000000000000000000004884b426556b92883d", feed: "0xB3cE282CD188b35DA0E38D8Bc7d58e33173D202a" , pool: "0x66DCd42E6314B287110922AE36cB2a8bdEECc153" },
  { symbol: "NVDAc", token: "0xb20000000000000000000078ee7ce2fE4908108C", feed: "0x04689a41629776563E6822F76f2e57D148d28513" , pool: "0xF668e21993f0ACd7ab00BB1cFbAeD0df28A3C8EC" },
  { symbol: "SNDKc", token: "0xb200000000000000000000397293Cb8cda9a10c5", feed: "0x388b0dC46C0Fb05A74BeE0994fa5b02c6Fcca2eA" , pool: "0x2836e062a3fe75943a7F4A552E2365b98E414E75" },
  { symbol: "SPCXc", token: "0xb2000000000000000000007b9fcbd005511aCBd5", feed: "0x6A634B235903C4ad6376892180d6fF8612e3Fa68" , pool: "0x880dB7Dda4407D99508574E680d067D1164B3cFE" },
  { symbol: "TSLAc", token: "0xb2000000000000000000001e800a7f5189430cD0", feed: "0xFaf869185383a24F8cb00e27BdA6b63B9905DCb4" , pool: "0x7A33000372f3F028f074182CCb9d16cBEEfBF920" },
];

export function isB20Address(addr: string): boolean {
  return /^0x[bB]2[0-9a-fA-F]{38}$/.test(addr) && addr.toLowerCase().startsWith("0xb2000000");
}
