import { A, C, Code, H2, List, Note, P, Pager, Table, Title } from "@/components/docs/kit";

export const metadata = { title: "How baskets work" };

export default function Baskets() {
  return (
    <>
      <Title lead="A basket is an ERC-20 backed one to one by tokenized stocks. It never holds anything else, never needs a price to mint or redeem, and never needs rebalancing.">
        How baskets work
      </Title>

      <H2>Units and composition</H2>
      <P>
        Each basket is a <C>StockBasket</C> contract with a fixed list of stock tokens and a fixed amount of each per
        basket unit. The amounts are set when the basket is created and can never change. There is no owner, admin or
        upgrade path.
      </P>
      <Table
        head={["Basket", "Holds per unit"]}
        rows={[
          ["Base Mag7 (bMAG7)", "0.1 each of AAPL, AMZN, GOOGL, META, MSFT, NVDA, TSLA"],
          ["AI Compute (bAI5)", "NVDA, SNDK, INTC, MSFT, GOOGL, about $20 of each at launch"],
          ["Frontier (bFRNT)", "SPCX, ANT, TSLA, NVDA, equal value at launch"],
          ["Crypto Balance Sheet (bCRYP)", "MSTR, CRCL, equal value at launch"],
        ]}
      />
      <P>
        Weights are by value only at the moment of creation. After that the basket holds fixed token amounts, so the
        weights drift with prices, like a price-weighted index.
      </P>

      <H2>Mint and redeem in kind</H2>
      <P>
        Minting takes the exact stock amounts for the units you ask for; redeeming hands them back. This is how ETF
        creation units work, and it has three useful properties:
      </P>
      <List
        items={[
          <>
            <strong>No oracle.</strong> Mint and redeem never read a price, so they work on weekends and can&apos;t be
            manipulated through a price feed.
          </>,
          <>
            <strong>Always solvent.</strong> Minting rounds up and redeeming rounds down, so the basket always holds at
            least what its supply is owed. Stateful invariant tests check this over 128,000 random calls.
          </>,
          <>
            <strong>Anyone can do it.</strong> If you already hold the stocks you don&apos;t need the app or a DEX.
          </>,
        ]}
      />
      <Code label="Solidity">{`
uint256[] memory need = StockBasket(bMAG7).previewMint(1e18); // amounts for 1 unit
// approve each component for its amount, then:
StockBasket(bMAG7).mint(1e18, msg.sender);
StockBasket(bMAG7).redeem(1e18, msg.sender);
`}</Code>
      <P>
        Most people don&apos;t hold every component, so the app buys them for you with USDC. See{" "}
        <A href="/docs/buy-with-usdc">Buy with USDC</A>.
      </P>

      <H2>Dividends and multipliers</H2>
      <P>
        Coinbase stock tokens use a multiplier (ERC-8056). When a company pays a dividend, Coinbase reinvests it by
        raising the token&apos;s multiplier, so each token stands for slightly more than one share. A stock split does
        the same in one step: one SNDK token currently stands for 8 shares.
      </P>
      <P>
        Because a basket holds raw tokens, every multiplier increase raises the shares behind each basket unit
        automatically. Basket pages show both <em>tokens per unit</em> (fixed) and <em>shares per unit</em> (grows).
      </P>

      <H2>Value per unit</H2>
      <P>
        <C>nav()</C> values one unit from the Chainlink feed of each stock and returns whether every feed is fresh.
        Chainlink&apos;s stock feeds already include the multiplier (they price one token), so the value is simply
        tokens per unit times each feed price.
      </P>
      <Code label="Solidity">{`(uint256 navPerUnit, bool allFresh) = StockBasket(bMAG7).nav();`}</Code>
      <Note>
        <C>nav()</C> is for display. Chainlink stock feeds stop updating when US markets close and hold Friday&apos;s
        value all weekend. Anything that settles money against a basket price should use the guarded oracle in{" "}
        <A href="/docs/weekend-prices">Weekend prices and lending</A>.
      </Note>
      <P>
        The app also shows a <em>market value</em>: each stock priced from its Aerodrome pool, which trades 24/7. The
        difference between the two is the basket&apos;s premium or discount.
      </P>

      <Pager href="/docs/baskets" />
    </>
  );
}
