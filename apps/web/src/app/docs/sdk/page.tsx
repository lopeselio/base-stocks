import { A, C, Code, H2, P, Pager, Table, Title } from "@/components/docs/kit";

export const metadata = { title: "TypeScript SDK" };

export default function Sdk() {
  return (
    <>
      <Title lead="@base-stocks/sdk is a TypeScript library on viem for Coinbase tokenized stocks and Punnet baskets: listings, prices with staleness, portfolios, baskets and USDC quotes.">
        TypeScript SDK
      </Title>

      <H2>Install</H2>
      <Code label="Terminal">{`npm i @base-stocks/sdk viem`}</Code>

      <H2>Quickstart</H2>
      <Code label="TypeScript">{`
import { createPublicClient, http } from "viem";
import { base } from "viem/chains";
import { StocksApi, readPortfolio, readFeedPrice, feedFor, formatUsd } from "@base-stocks/sdk";

const client = createPublicClient({ chain: base, transport: http() });

const stocks = await new StocksApi().listStocks();            // every listing, paginated for you
const price = await readFeedPrice(client, feedFor("NVDAc")!); // { answer, updatedAt, ageSeconds, stale }
if (price.stale) console.warn("market closed or feed frozen");

for (const p of await readPortfolio(client, "0x…")) {
  console.log(p.symbol, p.shares, p.valueUsd && formatUsd(p.valueUsd));
}
`}</Code>

      <H2>What it covers</H2>
      <Table
        head={["Area", "Functions", "Notes"]}
        rows={[
          ["Listings", <C key="a">StocksApi</C>, "Coinbase's Tokenized Stocks API with pagination and normalised fields"],
          ["Shares", <><C>toShares</C>, <C>toRaw</C></>, "Convert tokens and shares with the multiplier, rounding like the chain"],
          ["Feed prices", <><C>readFeedPrice</C>, <C>feedFor</C></>, "Chainlink prices with age and a stale flag"],
          ["Any stock, 24/7", <C key="b">readStockPrice</C>, "Fresh feed, else the 30-minute Aerodrome pool average"],
          ["Lending-safe price", <C key="c">guardPrice</C>, "The same rules as GuardedPriceLib, off-chain"],
          ["Portfolios", <C key="d">readPortfolio</C>, "A wallet's stocks via multicall, with shares and USD value"],
          ["Baskets", <><C>readBasket</C>, <C>basketPools</C></>, "Components, shares per unit, value per unit, freshness"],
          ["USDC trades", <><C>quoteZapMint</C>, <C>withSlippage</C></>, "Exact BasketZap quotes and slippage bounds"],
          ["Addresses and ABIs", <C key="e">BASE_STOCKS_DEPLOYMENTS</C>, "Factory, bMAG7, zap, oracle; ABIs for every contract"],
        ]}
      />

      <H2>Prices for stocks without a feed</H2>
      <Code label="TypeScript">{`
import { readStockPrice } from "@base-stocks/sdk";

const p = await readStockPrice(client, ORCLc); // ORCL has no Chainlink feed
// { usd: 98.26, source: "pool", pool: { twapUsd, spotUsd, liquidity, … } }
`}</Code>
      <P>
        <C>source</C> is <C>feed</C> when a fresh feed exists, <C>pool</C> when the price comes from a liquid pool, and{" "}
        <C>stale-feed</C> otherwise. A pool price is a market price and can sit above or below the feed value, so show
        both where it matters.
      </P>

      <H2>Read a basket</H2>
      <Code label="TypeScript">{`
import { readBasket, BASE_STOCKS_DEPLOYMENTS } from "@base-stocks/sdk";

const b = await readBasket(client, BASE_STOCKS_DEPLOYMENTS.bMAG7);
// components, sharesPerUnit, navPerUnit, navFresh
`}</Code>
      <P>
        Source and tests: <A href="https://github.com/lopeselio/base-stocks/tree/main/packages/sdk">packages/sdk</A>.
      </P>

      <Pager href="/docs/sdk" />
    </>
  );
}
