import { A, H2, P, Pager, Title } from "@/components/docs/kit";

export const metadata = { title: "FAQ and risks" };

export default function Faq() {
  return (
    <>
      <Title lead="Short answers to common questions, and the risks you take on.">FAQ and risks</Title>

      <H2>Who can use Punnet?</H2>
      <P>
        Coinbase tokenized stocks are not available to US persons and are restricted in some other places. The app turns
        trading off for US visitors. Check the issuer&apos;s terms for where you live.
      </P>

      <H2>Is there a fee?</H2>
      <P>
        No. Baskets, the factory and the zap take no fees. You pay Base gas, Aerodrome&apos;s pool fees and any price
        impact on each stock you buy or sell.
      </P>

      <H2>Can I trade on weekends?</H2>
      <P>
        Yes. Aerodrome pools trade every day, so buying and selling with USDC works at any hour, and minting and redeeming
        in kind never need a price. On weekends the pool prices can drift from Friday&apos;s close, so the premium or
        discount shown on each basket matters more.
      </P>

      <H2>Why is there no testnet version?</H2>
      <P>
        Coinbase has no testnet deployment of its stock tokens, and the Chainlink stock feeds and Aerodrome pools only
        exist on Base mainnet. Developers can run everything locally on a mainnet fork with{" "}
        <A href="https://github.com/lopeselio/base-stocks/blob/main/scripts/local-fork.sh">scripts/local-fork.sh</A>.
      </P>

      <H2>Who controls the contracts?</H2>
      <P>
        Nobody. No contract has an owner, an admin or an upgrade path, so nobody can pause, change or drain a basket. That
        also means bugs can&apos;t be patched in place; a fix means deploying new contracts.
      </P>

      <H2>What are the risks?</H2>
      <P>
        <strong>Unaudited code.</strong> Punnet is in beta. The contracts have unit, fuzz, invariant and mainnet-fork tests,
        but no external audit.
      </P>
      <P>
        <strong>Stock and issuer risk.</strong> A basket is only as good as the stock tokens it holds. Their value,
        transfer rules and availability depend on Coinbase and on the stocks themselves.
      </P>
      <P>
        <strong>Market prices.</strong> Buying with USDC pays pool prices, which can sit above or below the feed value,
        especially on weekends and in thin pools.
      </P>
      <P>
        <strong>Lending.</strong> Borrowing against bMAG7 can be liquidated if its value falls. When a weekend gap is too
        large, the oracle pauses borrowing, withdrawals of collateral and liquidations until the feeds update.
      </P>
      <P>
        <strong>AI features.</strong> Drafts and explanations come from a language model and can be wrong. They are not
        financial advice.
      </P>

      <H2>Where do I report a problem?</H2>
      <P>
        Open an issue at <A href="https://github.com/lopeselio/base-stocks/issues">github.com/lopeselio/base-stocks</A>.
      </P>

      <Pager href="/docs/faq" />
    </>
  );
}
