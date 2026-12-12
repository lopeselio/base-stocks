import Link from "next/link";
import { Pip } from "@/components/Pip";
import { A, H2, Note, P, Pager, Steps, Title } from "@/components/docs/kit";

export const metadata = { title: "Introduction" };

const START = [
  { href: "/docs/baskets", title: "How baskets work", body: "What a basket holds, how minting works, and why dividends compound." },
  { href: "/docs/weekend-prices", title: "Weekend prices and lending", body: "How a basket keeps a safe price when stock markets are closed." },
  { href: "/docs/sdk", title: "TypeScript SDK", body: "Read stocks, prices, portfolios and baskets from your own app." },
  { href: "/docs/agents", title: "Agents", body: "Give Claude, AgentKit or Bankr agents stock prices and basket trades." },
];

export default function DocsHome() {
  return (
    <>
      <div className="mb-8 flex items-center gap-5">
        <Pip size={72} />
        <div>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Punnet docs</h1>
          <p className="mt-1 text-muted">Stock baskets on Base, and the tools underneath them.</p>
        </div>
      </div>

      <Title lead="Punnet turns Coinbase tokenized stocks on Base into baskets: one token that holds several stocks, which you can buy with USDC, borrow against and build yourself.">
        Introduction
      </Title>

      <div className="grid gap-3 sm:grid-cols-2">
        {START.map((s) => (
          <Link key={s.href} href={s.href} className="rounded-xl border border-line p-4 hover:border-accent">
            <span className="font-medium">{s.title}</span>
            <span className="mt-1 block text-sm text-muted">{s.body}</span>
          </Link>
        ))}
      </div>

      <H2>What Punnet is</H2>
      <P>
        Coinbase issues almost 500 US stocks as tokens on Base. Each token is one share (adjusted for dividends and
        splits) and trades around the clock on Aerodrome. Owning a spread of them means buying each one, tracking
        each one, and finding a price for each one on weekends.
      </P>
      <P>
        A Punnet basket packs a fixed set of those tokens into a single ERC-20. One unit of the Base Mag7 basket
        (bMAG7), for example, holds 0.1 of each of Apple, Amazon, Alphabet, Meta, Microsoft, NVIDIA and Tesla. The
        basket holds the real tokens, so it is always worth exactly what it holds.
      </P>

      <H2>How it works</H2>
      <Steps
        items={[
          <>
            <strong>Buy</strong> a basket with USDC. One transaction buys every stock on Aerodrome and mints the basket.
            See <A href="/docs/buy-with-usdc">Buy with USDC</A>.
          </>,
          <>
            <strong>Hold</strong> it. Dividends are reinvested in each stock token, so the shares behind every basket unit
            grow without anyone rebalancing.
          </>,
          <>
            <strong>Borrow</strong> USDC against bMAG7 on Morpho. A guarded oracle keeps the price safe on weekends. See{" "}
            <A href="/docs/weekend-prices">Weekend prices and lending</A>.
          </>,
          <>
            <strong>Build</strong> your own basket from any stocks, or describe it in a sentence and let Claude draft it.
            See <A href="/docs/build">Build a basket</A>.
          </>,
          <>
            <strong>Sell</strong> any time: the basket is redeemed for its stocks, and each one is sold back to USDC.
          </>,
        ]}
      />

      <H2>Who it is for</H2>
      <P>
        People who want a spread of US stocks onchain in one token, and developers and AI agents who want to build on
        tokenized stocks without solving multipliers, frozen feeds and weekend pricing themselves. Everything is open
        source under the MIT licence at <A href="https://github.com/lopeselio/base-stocks">github.com/lopeselio/base-stocks</A>.
      </P>

      <Note tone="warn">
        Punnet is in beta. The contracts have tests and fork tests but no external audit. Coinbase tokenized stocks are
        not available to US persons, and trading in the app is disabled for US visitors. Nothing here is financial
        advice.
      </Note>

      <Pager href="/docs" />
    </>
  );
}
