# base-stocks

**Open-source developer toolkit for Coinbase tokenized stocks (B20) on Base.**
Built in public for [Base Stocks Maxxing](https://www.base.org/stocksmaxxing) (Nov 5 – Dec 12, 2026).

**Live:** app https://base-stocks-web.vercel.app · API https://base-stocks-api.vercel.app/v1/board ·
bMAG7 on Base [`0xaBf06F7e…D0BF`](https://basescan.org/address/0xaBf06F7e25E1cAbDB9D25FB80aAcD6D3d25eD0BF) ·
BasketZap [`0xE0Ac3EAc…98a1`](https://basescan.org/address/0xE0Ac3EAc27f9AB89f28c14b6B0a7329B7Dc398a1) ·
BasketOracle [`0x896eAb04…21E4`](https://basescan.org/address/0x896eAb049D3Fba66bf0d4651A42dFe8A779C21E4) ·
[Morpho bMAG7/USDC market](https://app.morpho.org/base/market/0x67df8168c3e814dccb91efa9f89ce3c0351b810d8625b06d09e1ace24c2f45ae)
([all deployments](docs/deployments.md))

There are 488 tokenized US equities on Base (2026-12-10), and only 14 of them have a Chainlink price feed. Every team
building on them runs into the same problems:

| Problem | What goes wrong | What this repo gives you |
|---|---|---|
| **Multipliers** | Dividends and splits change shares-per-token (ERC-8056). `balanceOf` ≠ shares. | `toShares` / `toRaw` that match onchain rounding, and pending-change detection |
| **Frozen feeds** | Chainlink equity feeds run 24/5 and *hold the last value* off-hours. | Staleness-aware `readFeedPrice` (TS) and `StockPriceLib.freshPrice` (Solidity) |
| **Double counting** | Feeds are total-return values. Multiplying by the multiplier again overstates value. | One explicit `PriceBasis`, documented in [docs/research.md](docs/research.md) |
| **Fork tests revert** | B20 tokens are native precompiles (`code == 0xef`). Foundry/Anvil hit `OpcodeNotFound`. | `B20ForkUtils.etchLive(token)`: real chain state, executable locally |
| **Discovery** | 488 stocks, a paginated API, and defaults omitted from responses. | Typed `StocksApi` client with pagination and normalized fields |
| **No price for most stocks** | Only 14 stocks have a NAV feed, and feeds freeze from Friday close to Sunday evening. | `PoolPriceLib` (Solidity) and `readStockPrice` (TS): Aerodrome TWAPs for any pooled stock, 24/7 |
| **Baskets need every stock** | In-kind minting means holding all 7 Mag7 stocks first. | `BasketZap`: buy or sell a whole basket with USDC in one transaction |
| **Weekend gap risk** | Lenders price stocks off feeds frozen at Friday's close while tokens trade 24/7. | `GuardedPriceLib`: fresh feed, else pool TWAP within a band, else revert |
| **Baskets are dead ends** | No oracle prices a basket, so no lending market can accept one. | `BasketOracle` (Chainlink + Morpho Blue interfaces) and a Morpho market script |

## Packages

| | |
|---|---|
| [`packages/sdk`](packages/sdk) | `@base-stocks/sdk`: TypeScript + viem. API client, onchain reads, multicall portfolio, math |
| [`packages/contracts`](packages/contracts) | Foundry. `StockBasket`, `BasketFactory`, `BasketZap`, `BasketOracle`, `StockPriceLib`, `PoolPriceLib`, `GuardedPriceLib`, `IB20Asset`, `B20Mock`, `B20ForkUtils` |
| [`packages/mcp`](packages/mcp) | `@base-stocks/mcp`: read-only MCP server so AI agents can query stocks, prices, portfolios and baskets |
| [`packages/agentkit`](packages/agentkit) | `@base-stocks/agentkit`: Coinbase AgentKit action provider. Agents price any stock and buy or sell baskets with USDC |
| [`integrations/bankr/base-stocks`](integrations/bankr/base-stocks) | Bankr skill: Bankr agents price any stock and buy or sell bMAG7 with USDC from the user's Bankr wallet |
| [`apps/api`](apps/api) | Fastify API (`/v1/board`, `/v1/stocks`, `/v1/stocks/:id/price`, `/v1/baskets`, …) with caching |
| [`apps/web`](apps/web) | Next.js app: live board with NAV vs 24/7 market prices, all stocks, a basket builder, and basket pages with USDC buy/sell and in-kind mint/redeem (trading disabled for US visitors) |
| [`examples/quickstart`](examples/quickstart) | Live stock board + portfolio CLI |
| [`scripts/local-fork.sh`](scripts/local-fork.sh) | Base mainnet fork with working B20 stocks and a deployed Mag7 basket |

## Run the app locally

```bash
./scripts/local-fork.sh                      # anvil fork + etched stocks + bMAG7, prints the factory
BASE_RPC_URL=http://127.0.0.1:8545 BASKET_FACTORY=<factory> pnpm --filter @base-stocks/api dev   # :4000
API_URL=http://localhost:4000 NEXT_PUBLIC_BASE_RPC_URL=http://127.0.0.1:8545 pnpm --filter @base-stocks/web dev
```

Without the fork (`BASE_RPC_URL` unset), the API and app read Base mainnet and show the Mag7 basket as a
live preview until a factory is deployed.

## Agents (MCP)

```bash
claude mcp add base-stocks -- npx -y @base-stocks/mcp
```

Then ask: *"What's the NAV of bMAG7 and are all its feeds fresh?"* or *"Value the stock portfolio of
0x…"*. Details in [packages/mcp](packages/mcp).

For agents that hold a wallet, the [AgentKit action provider](packages/agentkit) adds pricing for any
stock and buying or selling whole baskets with USDC:

```ts
import { AgentKit } from "@coinbase/agentkit";
import { baseStocksActionProvider } from "@base-stocks/agentkit";

const agentkit = await AgentKit.from({
  walletProvider,
  actionProviders: [baseStocksActionProvider()],
});
```

[Bankr](https://bankr.bot) agents get the same abilities from the
[`base-stocks` Bankr skill](integrations/bankr/base-stocks). Its script prints unsigned transactions,
which the agent submits from the user's Bankr wallet after one confirmation:

```text
> what's ORCL worth?
ORCLc: $94.27 (Aerodrome pool, 30-minute average).
> buy 0.01 bMAG7 with USDC
Buy 0.01 bMAG7 for about $2.40 USDC (at most $2.43)? yes/no
```

## Quickstart

```bash
git clone --recurse-submodules https://github.com/lopeselio/base-stocks
cd base-stocks && pnpm install && pnpm build
pnpm --filter @base-stocks/example-quickstart start            # live board
pnpm --filter @base-stocks/example-quickstart start 0xYourAddr # + your positions
```

```ts
import { createPublicClient, http } from "viem";
import { base } from "viem/chains";
import { StocksApi, readPortfolio, readFeedPrice, feedFor, formatUsd } from "@base-stocks/sdk";

const client = createPublicClient({ chain: base, transport: http() });

const stocks = await new StocksApi().listStocks();           // all 488, paginated for you
const price = await readFeedPrice(client, feedFor("NVDAc")!); // { answer, updatedAt, ageSeconds, stale }
if (price.stale) console.warn("market closed or feed frozen");

for (const p of await readPortfolio(client, "0x…")) {
  console.log(p.symbol, p.shares, p.valueUsd && formatUsd(p.valueUsd));
}
```

### Solidity

```bash
forge install lopeselio/base-stocks
echo "base-stocks/=lib/base-stocks/packages/contracts/src/" >> remappings.txt
```

```solidity
import {StockPriceLib} from "base-stocks/StockPriceLib.sol";

// reverts StalePrice / InvalidPrice / IncompleteRound. Never settle against a frozen feed.
uint256 usd18 = StockPriceLib.valueOf(NVDAc, NVDA_FEED, amount, 1 days);
if (StockPriceLib.multiplierChangeImminent(NVDAc, 1 hours)) revert CorporateActionWindow();
```

### Stock baskets (on-chain indexes)

`StockBasket` is a fixed-composition ERC-20 backed 1:1 by B20 stocks, minted and redeemed **in-kind**
(like ETF creation units). Anyone can launch one through `BasketFactory`.

- **No oracle on mint/redeem.** It works 24/7, including weekends when equity feeds are frozen, and
  can't be oracle-manipulated.
- **Dividends compound automatically.** The vault holds raw B20 tokens, so reinvested dividends (multiplier
  increases) raise the shares behind every basket unit. No keeper, no rebalancing.
- **Always solvent.** Mint rounds up and redeem rounds down. This is checked by stateful invariant tests
  (128k random calls).
- **`nav()` is for display only** and returns `allFresh` so integrators never price against stale feeds.

```solidity
address bMAG7 = factory.createBasket("Base Mag7", "bMAG7", tokens, unitAmounts, feeds, 4 days);
uint256[] memory need = StockBasket(bMAG7).previewMint(1e18); // approve each, then:
StockBasket(bMAG7).mint(1e18, msg.sender);
(uint256 navPerUnit, bool fresh) = StockBasket(bMAG7).nav();
```

```ts
import { readBasket } from "@base-stocks/sdk";
const b = await readBasket(client, bMAG7); // components, sharesPerUnit, navPerUnit, navFresh
```

Live check on a Base mainnet fork: a 7-stock bMAG7 (0.1 of each) priced at **$268.19 per unit**
against the real Chainlink feeds (`test/BasketFork.t.sol`). Deploy with `script/DeployMag7.s.sol`.

### Buy a basket with USDC (BasketZap)

In-kind minting needs every component, so `BasketZap` does the shopping. It buys each stock on its
Aerodrome Slipstream USDC pool with exact-output swaps, mints the basket and refunds unused USDC, all
in one transaction. Selling redeems in-kind and sells every component.

- Every pool is checked against the Slipstream factory, and the USDC budget is enforced in the
  swap callback. The zap holds no funds between calls and has no owner or fees.
- `quoteMint` / `quoteRedeem` run the real swaps in an `eth_call` and revert with the result, so quotes
  match execution exactly.

```ts
import { BASE_STOCKS_DEPLOYMENTS, quoteZapMint, basketPools, withSlippage } from "@base-stocks/sdk";
const pools = basketPools(basket);                       // one USDC pool per component
const { usdcIn } = await quoteZapMint(client, BASE_STOCKS_DEPLOYMENTS.basketZap, bMAG7, 10n ** 18n, pools);
// approve USDC, then zap.mintWithUsdc(bMAG7, 1e18, withSlippage(usdcIn, 100, "max"), me, pools, deadline)
```

Against the live bMAG7 and live Aerodrome pools on a mainnet fork (`test/ZapFork.t.sol`), 1 bMAG7 cost
**$244.73 in USDC with a NAV of $244.84**, and selling it back returned $244.59 (a 0.06% round trip).

### Prices for every stock, including on weekends

Coinbase's Chainlink feeds cover 14 of the 488 stocks and hold Friday's close all weekend. The
stock/USDC pools on Aerodrome trade 24/7, so a time-weighted average price fills both gaps:

```ts
import { readStockPrice } from "@base-stocks/sdk";
const p = await readStockPrice(client, ORCLc); // no NAV feed exists for ORCL
// { usd: 98.26, source: "pool", pool: { twapUsd, spotUsd, liquidity, … } }
```

`source` is `feed` when a fresh NAV feed exists, otherwise `pool` (a 30-minute TWAP with in-range
liquidity), otherwise `stale-feed`. In Solidity, `PoolPriceLib.twapUsdPerToken(pool, token, window)`
does the same from the pool's oracle. A pool price is a **market** price and can trade at a premium or
discount to NAV, so the API, the app and the agent tools always show both, plus the premium.

### Weekend-safe prices for lenders (GuardedPriceLib)

Aave and Morpho already accept these stocks as collateral, but their feeds hold Friday's close while the
tokens keep trading. `GuardedPriceLib.price` gives one answer that is safe to lend or liquidate against
at any hour:

1. a fresh NAV feed, if there is one;
2. otherwise the pool TWAP, but only if the pool is liquid and within `maxDeviationBps` of the last NAV;
3. otherwise it **reverts**, which pauses borrows and liquidations for the weekend instead of acting on
   a price that no one can arbitrage.

```solidity
(uint256 usd, GuardedPriceLib.Source src) = GuardedPriceLib.price(NVDAc, NVDA_FEED, NVDA_POOL,
    GuardedPriceLib.Params({maxFeedAge: 26 hours, twapWindow: 30 minutes, maxDeviationBps: 1000,
                            minLiquidity: 1e9, allowPoolOnly: false}));
```

`guardPrice(feed, pool, opts)` in the SDK makes the same decision off-chain.

### Lend against a basket (BasketOracle + Morpho Blue)

`BasketOracle` prices one unit of any StockBasket with the guard above. It exposes both Chainlink's
`latestRoundData` (8 decimals) and Morpho Blue's `price()`, so a basket can be collateral in a lending
market. `script/CreateMorphoMarket.s.sol` creates a permissionless Morpho market: USDC loans against
bMAG7, AdaptiveCurveIRM, 62.5% LLTV.

On a mainnet fork with the live bMAG7 (`test/MorphoFork.t.sol`):
- 10 bMAG7 of collateral borrowed $1,503 USDC, and borrowing past 62.5% reverted;
- with the feeds frozen (a simulated weekend), borrowing kept working on pool prices;
- a simulated 30% weekend gap in one component paused borrowing.

### Build your own basket

`/build` in the app lets anyone pick stocks and weights and deploy a basket through `BasketFactory`.
A basket whose components all have Aerodrome pools can be bought with USDC through BasketZap straight away.

### Fork testing B20

```solidity
import {B20ForkUtils} from "base-stocks/testing/B20ForkUtils.sol";

function setUp() public {
    vm.createSelectFork(vm.envString("BASE_RPC_URL"));
    B20ForkUtils.etchLive(GOOGLc);            // live symbol/decimals/multiplier/supply
    B20ForkUtils.deal(GOOGLc, alice, 10e8);   // 10 tokens
}
```

## Develop

```bash
pnpm --filter @base-stocks/sdk test                 # unit
LIVE=1 pnpm --filter @base-stocks/sdk test          # + Base mainnet
cd packages/contracts && forge test                 # unit + fuzz
BASE_RPC_URL=https://mainnet.base.org forge test --mc ForkTest
```

## Status

Pre-alpha, built in public. Open questions and verified facts are in
[docs/research.md](docs/research.md). Corrections are very welcome.

> Not affiliated with Coinbase or Base. Not financial advice. Tokenized stocks are restricted in some
> jurisdictions (including the US). Read the issuer's terms.

MIT licensed.
