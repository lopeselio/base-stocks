import { A, Addr, C, Code, H2, List, Note, P, Pager, Steps, Title } from "@/components/docs/kit";

export const metadata = { title: "Buy with USDC" };

export default function BuyWithUsdc() {
  return (
    <>
      <Title lead="BasketZap buys every stock in a basket on Aerodrome, mints the basket and refunds unused USDC, all in one transaction. Selling does the reverse.">
        Buy with USDC
      </Title>

      <H2>In the app</H2>
      <Steps
        items={[
          <>Open a basket from <A href="/markets">Markets</A> and choose <em>Buy</em>.</>,
          <>Enter how many units you want. The panel shows what you pay, the most you could pay with 1% slippage, and the price per unit against its value.</>,
          <>Connect a wallet, approve USDC once, and confirm. The basket lands in your wallet in the same transaction.</>,
        ]}
      />
      <P>Quotes show before you connect a wallet, so you can check the price first.</P>

      <H2>What happens onchain</H2>
      <List
        items={[
          <>For each stock, the zap does an exact-output swap on that stock&apos;s USDC pool on Aerodrome Slipstream, buying exactly what the basket needs.</>,
          <>It mints the basket units to you and sends back any USDC it didn&apos;t spend.</>,
          <>Your USDC limit is enforced inside the swap callback, so the transaction reverts rather than overspend.</>,
          <>Every pool is checked against the Slipstream factory. The zap holds no funds between calls and has no owner or fees.</>,
        ]}
      />
      <P>
        Selling redeems your units for their stocks and sells each one for USDC, with a minimum you set. The zap lives at{" "}
        <Addr a="0xE0Ac3EAc27f9AB89f28c14b6B0a7329B7Dc398a1" />.
      </P>

      <H2>Exact quotes</H2>
      <P>
        <C>quoteMint</C> and <C>quoteRedeem</C> run the real swaps inside an <C>eth_call</C> and revert with the result,
        so a quote matches execution in the same block. On a mainnet fork, 1 bMAG7 cost $244.73 against a value of
        $244.84, and selling it back returned $244.59, a 0.06% round trip.
      </P>
      <Code label="TypeScript">{`
import { BASE_STOCKS_DEPLOYMENTS, quoteZapMint, basketPools, withSlippage } from "@base-stocks/sdk";

const pools = basketPools(basket); // one USDC pool per component
const { usdcIn } = await quoteZapMint(client, BASE_STOCKS_DEPLOYMENTS.basketZap, bMAG7, 10n ** 18n, pools);
// approve USDC, then:
// zap.mintWithUsdc(bMAG7, 1e18, withSlippage(usdcIn, 100, "max"), me, pools, deadline)
`}</Code>

      <Note>
        A basket can be bought with USDC only when every stock in it has an Aerodrome USDC pool. The builder marks
        stocks without one.
      </Note>

      <Pager href="/docs/buy-with-usdc" />
    </>
  );
}
