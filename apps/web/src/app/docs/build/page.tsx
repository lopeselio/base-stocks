import { A, C, Code, H2, List, Note, P, Pager, Steps, Title } from "@/components/docs/kit";

export const metadata = { title: "Build a basket" };

export default function Build() {
  return (
    <>
      <Title lead="Anyone can create a basket through BasketFactory, from the app or from code. Describe it in a sentence and Claude drafts the stocks and weights for you.">
        Build a basket
      </Title>

      <H2>In the app</H2>
      <Steps
        items={[
          <>Open <A href="/build">Build a basket</A>.</>,
          <>
            Describe what you want to own, for example &ldquo;Chips and the clouds that rent them, tilted to
            NVIDIA&rdquo;, and choose <em>Draft basket</em>. Or tick stocks and set weights yourself.
          </>,
          <>Check the weights, the value of one unit, the name and the symbol.</>,
          <>Connect a wallet and create it. The new basket gets its own page straight away.</>,
        ]}
      />

      <H2>Describe your basket</H2>
      <P>
        The drafter sends your sentence to Claude Haiku with a list of the stocks that have both a Chainlink feed and an
        Aerodrome pool, so every draft can be bought with USDC. It returns two to eight stocks with weights from 1 to
        10, a one-line reason for each, and a name and symbol.
      </P>
      <List
        items={[
          <>The server checks every pick against the list and drops anything else, so a draft can&apos;t include a stock that doesn&apos;t exist.</>,
          <>If the idea can&apos;t be built from the available stocks, it says why instead of forcing a draft.</>,
          <>Drafts are suggestions. They fill in the builder and you can change anything before you create the basket.</>,
          <>Requests are rate limited per visitor and per day.</>,
        ]}
      />

      <H2>Explain this basket</H2>
      <P>
        Every basket page has an <em>Explain this basket</em> button. Claude writes three or four sentences from the
        basket&apos;s onchain data: what ties the companies together, which holdings dominate by value, and how it moved
        over 7 and 30 days. It doesn&apos;t predict prices or recommend trades. Each basket&apos;s answer is cached for six
        hours.
      </P>
      <Note>AI drafts and explanations are not financial advice.</Note>

      <H2>From code</H2>
      <Code label="Solidity">{`
address basket = factory.createBasket(
    "Base Mag7", "bMAG7",
    tokens,       // stock token addresses
    unitAmounts,  // tokens per unit, 8 decimals
    feeds,        // Chainlink feed per token
    4 days        // max price age for nav()
);
`}</Code>
      <P>
        <C>BasketFactory.isBasket(address)</C> tells you whether an address is a basket it created. Baskets have no owner,
        so once created nobody can change them.
      </P>

      <Pager href="/docs/build" />
    </>
  );
}
