import { A, Addr, C, Code, H2, Note, P, Pager, Steps, Table, Title } from "@/components/docs/kit";

export const metadata = { title: "Weekend prices and lending" };

export default function WeekendPrices() {
  return (
    <>
      <Title lead="Stock tokens trade every day, but their Chainlink feeds stop when US markets close. BasketOracle gives one price that is safe to lend against at any hour, or refuses to give one.">
        Weekend prices and lending
      </Title>

      <H2>The weekend gap</H2>
      <P>
        Coinbase&apos;s Chainlink feeds run 24/5. From Friday&apos;s close to Sunday evening they hold Friday&apos;s
        value, while the tokens keep trading on Aerodrome. A lender pricing collateral from the feed would value it at
        a number nobody can trade at, and news over the weekend can move the real price far from it.
      </P>
      <P>Only 14 of the almost 500 stocks have a feed at all. For the rest, a pool price is the only price.</P>

      <H2>The guarded price</H2>
      <P>
        <C>GuardedPriceLib</C> decides each stock&apos;s price in this order:
      </P>
      <Steps
        items={[
          <>A fresh Chainlink feed, if there is one.</>,
          <>
            Otherwise the 30-minute average price from its Aerodrome pool, but only if the pool is liquid and within a
            set band (10% for bMAG7) of the last feed price.
          </>,
          <>
            Otherwise it <strong>reverts</strong>. Borrowing and liquidations pause until the feeds update, instead of
            acting on a price no one can arbitrage.
          </>,
        ]}
      />
      <Code label="Solidity">{`
(uint256 usd, GuardedPriceLib.Source src) = GuardedPriceLib.price(NVDAc, NVDA_FEED, NVDA_POOL,
    GuardedPriceLib.Params({maxFeedAge: 26 hours, twapWindow: 30 minutes, maxDeviationBps: 1000,
                            minLiquidity: 1e9, allowPoolOnly: false}));
`}</Code>

      <H2>BasketOracle</H2>
      <P>
        <C>BasketOracle</C> applies the guard to every stock in a basket and adds them up. It speaks both
        Chainlink&apos;s <C>latestRoundData</C> (8 decimals) and Morpho Blue&apos;s <C>price()</C>, so a basket can be
        collateral in a lending market. The bMAG7 oracle is <Addr a="0x896eAb049D3Fba66bf0d4651A42dFe8A779C21E4" />.
      </P>
      <Table
        head={["Setting", "bMAG7 oracle", "Meaning"]}
        rows={[
          [<C key="a">maxFeedAge</C>, "26 hours", "How long a feed stays trusted after its last update"],
          [<C key="b">twapWindow</C>, "30 minutes", "Averaging window for pool prices"],
          [<C key="c">maxDeviationBps</C>, "1000 (10%)", "How far a pool may drift from the last feed price"],
          [<C key="d">allowPoolOnly</C>, "false", "Stocks without a feed are not accepted"],
        ]}
      />
      <P>
        You can watch it live in the weekend panel on the <A href="/">home page</A> and on the bMAG7 page: the frozen
        feed value, the 24/7 pool value, the price lenders get right now, and when the oracle will switch to pools.
      </P>

      <H2>Borrow USDC against bMAG7</H2>
      <P>
        A permissionless{" "}
        <A href="https://app.morpho.org/base/market/0x67df8168c3e814dccb91efa9f89ce3c0351b810d8625b06d09e1ace24c2f45ae">
          Morpho Blue market
        </A>{" "}
        lends USDC against bMAG7 with BasketOracle, the AdaptiveCurveIRM and a 62.5% LLTV. On a mainnet fork:
      </P>
      <Table
        head={["Test", "Result"]}
        rows={[
          ["10 bMAG7 of collateral", "Borrowed $1,503 USDC; borrowing past 62.5% reverted"],
          ["Feeds frozen (simulated weekend)", "Borrowing kept working on pool prices"],
          ["30% weekend gap in one stock", "Borrowing paused"],
        ]}
      />
      <Note>The market is new and empty: borrowing starts once someone supplies USDC to it.</Note>

      <H2>Off-chain</H2>
      <P>
        The SDK makes the same decision off-chain with <C>guardPrice(feed, pool, opts)</C>, and{" "}
        <C>readStockPrice(client, token)</C> prices any pooled stock 24/7.
      </P>

      <Pager href="/docs/weekend-prices" />
    </>
  );
}
