import { A, C, Code, H2, P, Pager, Table, Title } from "@/components/docs/kit";

export const metadata = { title: "Public API" };

const BASE = "https://base-stocks-api.vercel.app";

export default function Api() {
  return (
    <>
      <Title lead="A free, read-only JSON API over Base mainnet. No key needed. Responses are cached at the edge for 15 seconds to 10 minutes.">
        Public API
      </Title>

      <Code label="Terminal">{`curl ${BASE}/v1/baskets`}</Code>

      <H2>Endpoints</H2>
      <Table
        head={["Endpoint", "Returns"]}
        rows={[
          [<C key="1">GET /v1/board</C>, "Every stock with a feed: price, feed age, stale flag, pool price, 7 and 30-day change"],
          [<C key="2">GET /v1/stocks</C>, "All listed stocks: symbol, name, address, multiplier, price, supply, logo"],
          [<C key="3">GET /v1/stocks/:id/price</C>, "One stock's price by symbol (e.g. ORCLc) or address, with its source"],
          [<C key="4">GET /v1/baskets</C>, "Every basket from the factory with value per unit and returns"],
          [<C key="5">GET /v1/baskets/:address</C>, "One basket: holdings, tokens and shares per unit, value, market value, premium"],
          [<C key="6">GET /v1/baskets/:address/history</C>, "Value of one unit every 6 hours over the last 30 days, from Chainlink history"],
          [<C key="h">GET /v1/history</C>, "30 days of prices for every stock with a feed, on one 6-hour grid (powers the builder chart)"],
          [<C key="7">GET /v1/weekend</C>, "bMAG7's lending price right now: feed vs pool per stock, oracle answer, switch time"],
          [<C key="8">GET /v1/baskets/preview/mag7</C>, "What a Mag7 basket would hold, priced live"],
          [<C key="9">GET /health</C>, "Liveness"],
        ]}
      />

      <H2>Example: the weekend panel</H2>
      <Code label="GET /v1/weekend (shortened)">{`
{
  "symbol": "bMAG7",
  "feedValue": 247.06,
  "marketValue": 247.66,
  "feedsTrustedUntil": 1797103574,
  "maxDeviationBps": 1000,
  "oracle_": { "ok": true, "value": 247.06, "poolPriced": 0 },
  "components": [
    { "symbol": "AAPLc", "feedPrice": 339.64, "marketPrice": 340.26, "gapBps": 18, "source": "feed" }
  ]
}
`}</Code>
      <P>
        <C>source</C> is what BasketOracle would use for that stock: <C>feed</C>, <C>pool</C> or <C>paused</C>. When the
        oracle refuses to price, <C>oracle_</C> is <C>{`{ "ok": false, "reason": "PriceOutOfBand" }`}</C>.
      </P>

      <H2>Notes</H2>
      <P>
        Prices are numbers in USD. Token amounts are strings in raw units (8 decimals for stocks, 18 for baskets).
        Timestamps are Unix seconds, except <C>updatedAt</C> on the board, which is milliseconds. The API is open source
        in <A href="https://github.com/lopeselio/base-stocks/tree/main/apps/api">apps/api</A> and can be pointed at a
        local fork with <C>BASE_RPC_URL</C>.
      </P>

      <Pager href="/docs/api" />
    </>
  );
}
