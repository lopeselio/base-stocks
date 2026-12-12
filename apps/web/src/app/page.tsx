import { HeroPip } from "@/components/HeroPip";
import Link from "next/link";
import { BASE_STOCKS_DEPLOYMENTS, BMAG7_MORPHO_MARKET_ID } from "@base-stocks/sdk";
import { api } from "@/lib/api";
import { basescan, short, usd } from "@/lib/format";
import { Change } from "@/components/Change";
import { StockLogo } from "@/components/StockLogo";
import { WeekendPanel } from "@/components/WeekendPanel";
import { BuiltOnBase } from "@/components/Brand";
import { InView } from "@/components/landing/InView";
import { WeekChart } from "@/components/landing/WeekChart";
import { AgentTerminal, GuardBand, WeightBars, ZapFlow } from "@/components/landing/Graphics";
import "./landing.css";

export const dynamic = "force-dynamic";

const GITHUB = "https://github.com/lopeselio/base-stocks";

export default async function Landing() {
  const [board, baskets, stocks, weekend, history] = await Promise.all([
    api.board().catch(() => []),
    api.baskets().catch(() => []),
    api.stocks().catch(() => []),
    api.weekend().catch(() => null),
    api.stockHistory().catch(() => null),
  ]);
  const mag7 = baskets.find((b) => b.symbol === "bMAG7");
  const day = new Date().getUTCDay();
  const closed = day === 6 || day === 0 || (!!weekend && Date.now() / 1000 - weekend.feedsUpdatedAt > 6 * 3600);
  const icon = new Map(stocks.map((s) => [s.contractAddress.toLowerCase(), s.iconUrl]));
  const listed = stocks.length || 498;
  const bmag7 = baskets.find((b) => b.address.toLowerCase() === BASE_STOCKS_DEPLOYMENTS.bMAG7.toLowerCase());
  const nvda = board.find((r) => r.symbol.startsWith("NVDA"));
  const nav = bmag7?.navPerUnit;

  const conversation: { who: "you" | "agent"; text: string }[] = [
    { who: "you", text: "What is NVDA trading at?" },
    {
      who: "agent",
      text: !nvda
        ? "I check the Chainlink feed first, then the Aerodrome pool."
        : nvda.stale && nvda.marketPrice
          ? `${usd(nvda.marketPrice)} on Aerodrome. The Chainlink feed is paused until markets reopen.`
          : `${usd(nvda.price)} from the Chainlink feed${nvda.marketPrice ? `, ${usd(nvda.marketPrice)} on Aerodrome` : ""}. Safe to lend against.`,
    },
    { who: "you", text: "Buy 0.01 bMAG7 with USDC." },
    {
      who: "agent",
      text: nav
        ? `That costs about ${usd(nav * 0.01 * 1.002)} USDC, ${usd(nav * 0.01 * 1.012)} at most with 1% slippage. Go ahead?`
        : "Quoted in USDC with 1% slippage. Go ahead?",
    },
  ];

  const contracts = [
    { name: "bMAG7", role: "Magnificent 7 index token", address: BASE_STOCKS_DEPLOYMENTS.bMAG7 },
    { name: "BasketFactory", role: "Deploys new baskets", address: BASE_STOCKS_DEPLOYMENTS.basketFactory },
    { name: "BasketZap", role: "Buys and sells baskets with USDC", address: BASE_STOCKS_DEPLOYMENTS.basketZap },
    { name: "BasketOracle", role: "Weekend-safe bMAG7 price", address: BASE_STOCKS_DEPLOYMENTS.bMAG7Oracle },
  ];

  return (
    <div className="-mt-10">
      <section className="relative pt-14 pb-10 sm:pt-20">
        <HeroPip closed={closed} />
        <BuiltOnBase />
        <h1 className="mt-6 max-w-[15ch] text-5xl leading-[1.02] font-semibold tracking-[-0.035em] sm:text-7xl">
          Index funds you can mint on a Saturday.
        </h1>
        <p className="mt-6 max-w-[60ch] text-lg leading-relaxed text-muted sm:text-xl">
          Open-source contracts and tools for Coinbase tokenized stocks on Base. Buy a stock index with USDC, price any
          stock around the clock, and borrow against your basket without being liquidated on a stale weekend price.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link href="/markets" className="rounded-lg bg-accent px-5 py-3 font-medium text-white hover:bg-accent-hover">
            Open the app
          </Link>
          <Link href="/build" className="rounded-lg border border-line px-5 py-3 font-medium hover:border-accent">
            Build a basket
          </Link>
          <a href={GITHUB} className="px-2 py-3 font-medium text-muted hover:text-ink">
            Read the code
          </a>
        </div>
        {board.length > 0 && (
          <div className="lp-tape mt-12 overflow-hidden" aria-label="Stocks held by the baskets, with live prices">
            <div className="lp-tape-row flex w-max gap-3">
              {[0, 1].map((copy) =>
                board.map((r) => (
                  <span
                    key={`${copy}-${r.token}`}
                    aria-hidden={copy === 1}
                    className="flex items-center gap-2.5 rounded-full border border-line bg-surface py-1.5 pr-4 pl-1.5 text-sm"
                  >
                    <StockLogo src={icon.get(r.token.toLowerCase())} symbol={r.symbol} size={26} />
                    <span className="font-medium">{r.symbol.replace(/c$/, "")}</span>
                    <span className="num">{usd(r.price)}</span>
                    <Change value={r.return7d} className="text-xs" />
                  </span>
                )),
              )}
            </div>
          </div>
        )}
      </section>

      <section className="overflow-hidden rounded-3xl bg-[#0000ff] p-5 text-white sm:p-10">
        <div className="flex flex-wrap items-end justify-between gap-4 pb-4">
          <p className="max-w-[34ch] text-xl leading-snug font-medium sm:text-2xl">
            Stock tokens trade every hour of the week. Their price feeds don&apos;t.
          </p>
          <div className="flex gap-5 text-sm text-white/80">
            <span className="flex items-center gap-2">
              <span className="h-0.5 w-6 bg-white" aria-hidden />
              Aerodrome pool price
            </span>
            <span className="flex items-center gap-2">
              <span className="h-1 w-6 rounded bg-[#9fc2ff]" aria-hidden />
              Chainlink NAV feed
            </span>
          </div>
        </div>
        <WeekChart />
        <p className="mt-2 text-xs text-white/60">Illustration of one trading week.</p>
      </section>

      {weekend && (
        <section className="mt-10">
          <WeekendPanel
            w={weekend}
            icons={new Map(stocks.filter((s) => s.iconUrl).map((s) => [s.symbol.toLowerCase(), s.iconUrl!]))}
            history={history}
            holdings={
              mag7 ? new Map(mag7.components.map((c) => [c.token.toLowerCase(), Number(c.unitAmount) / 1e8])) : undefined
            }
          />
        </section>
      )}

      <section className="py-20 sm:py-28">
        <p className="max-w-[46ch] text-2xl leading-snug font-medium tracking-tight sm:text-3xl">
          Base lists {listed} Coinbase stocks. Only {board.length || 14} have a Chainlink price, and every one of those
          holds Friday&apos;s value until Sunday night. Lenders, index funds and AI agents all need a price they can trust at any hour.
          Punnet provides one, along with the contracts that depend on it.
        </p>
        <div className="mt-14">
          <p className="text-sm text-muted">Built on</p>
          <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {PARTNERS.map((p) => (
              <li key={p.name}>
                <a
                  href={p.href}
                  className="flex h-full items-center gap-3 rounded-xl border border-line px-4 py-3 hover:border-accent"
                >
                  {p.logo === "base" ? (
                    <span className="h-7 w-7 shrink-0 rounded-[5px] bg-[#0000ff]" aria-hidden />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.logo} alt="" width={28} height={28} className="h-7 w-7 shrink-0 rounded-md" />
                  )}
                  <span className="leading-tight">
                    <span className="block text-sm font-semibold">{p.name}</span>
                    <span className="block text-xs text-muted">{p.role}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <div className="space-y-24 sm:space-y-32">
        <Feature
          title="Buy seven stocks in one transaction"
          body="BasketZap swaps your USDC for every stock in the basket on Aerodrome and mints the index token in the same transaction. Selling runs the same steps in reverse, and you set the most you'll pay before you sign."
          fact="First mainnet purchase: 0.005 bMAG7 for $1.2176, 0.11% above its value."
          link={{ href: `/basket/${BASE_STOCKS_DEPLOYMENTS.bMAG7}`, label: "Buy bMAG7" }}
        >
          <ZapFlow />
        </Feature>

        <Feature
          flip
          title="A weekend price lenders can rely on"
          body="The price guard uses the Chainlink feed while it's fresh. When the feed stops for the weekend, it uses the Aerodrome price instead, but only within 10% of Friday's close. Past that it refuses to answer, so a lending market pauses instead of liquidating anyone on a price nobody can check."
          fact="bMAG7 is accepted as collateral in a live Morpho market, priced this way."
          link={{
            href: `https://app.morpho.org/base/market/${BMAG7_MORPHO_MARKET_ID}`,
            label: "See the Morpho market",
          }}
        >
          <GuardBand />
        </Feature>

        <Feature
          title="Build your own index"
          body="Describe it in plain words and Claude drafts the stocks and weights, or pick them yourself. Name it and deploy it from your wallet. Every basket holds its stocks one to one, has no owner and charges no fees, and reinvested dividends grow it automatically."
          fact="Three themed baskets are live and buyable with USDC: AI Compute, Frontier (SpaceX, Anthropic, Tesla, NVIDIA) and Crypto Balance Sheet."
          link={{ href: "/build", label: "Describe your basket" }}
        >
          <WeightBars />
        </Feature>

        <Feature
          flip
          plain
          title="Built for AI agents"
          body="An MCP server and a Coinbase AgentKit provider let agents look up any stock, check whether a price is safe to lend against, and quote, buy or sell baskets with USDC. Each answer reports where the price came from."
          fact="The prices in this conversation come from the live API."
          link={{ href: `${GITHUB}/tree/main/packages/agentkit`, label: "Add it to your agent" }}
        >
          <AgentTerminal lines={conversation} />
        </Feature>
      </div>

      <section className="mt-28 sm:mt-36">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">Tools for builders and agents</h2>
            <p className="mt-4 max-w-[60ch] leading-relaxed text-muted">
              Everything the app uses is published for you to build on: two npm packages, an agent provider, a Bankr
              skill, a public API and the Solidity libraries.
            </p>
          </div>
          <a href={GITHUB} className="font-medium text-accent-ink hover:underline">
            All of it on GitHub
          </a>
        </div>
        <ul className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {TOOLS.map((t) => (
            <li key={t.name} className="flex flex-col rounded-2xl border border-line p-5">
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={t.logo} alt="" width={28} height={28} className="h-7 w-7 rounded-md" />
                <a href={t.href} className="font-semibold hover:text-accent-ink">
                  {t.name}
                </a>
                {t.badge && <span className="ml-auto rounded-full bg-tint px-2 py-0.5 text-xs text-muted">{t.badge}</span>}
              </div>
              <p className="mt-3 flex-1 text-sm leading-relaxed text-muted">{t.body}</p>
              <code className="mt-4 block rounded-lg bg-[#0a0b0d] px-3 py-2.5 font-mono text-[12.5px] leading-relaxed break-all text-[#e7e9ee]">
                {t.cmd}
              </code>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-28 border-t border-line pt-14 sm:mt-36">
        <div className="grid gap-10 md:grid-cols-[1fr_1.4fr]">
          <div>
            <h2 className="text-3xl font-semibold tracking-tight">Live on Base mainnet</h2>
            <p className="mt-4 max-w-[42ch] leading-relaxed text-muted">
              {nav
                ? `One bMAG7 is worth ${usd(nav)} right now, the sum of the seven stocks it holds.`
                : "bMAG7 holds the seven Magnificent 7 stocks one to one."}{" "}
              The contracts are immutable and have no admin keys.
            </p>
          </div>
          <div className="divide-y divide-line rounded-2xl border border-line">
            {contracts.map((c) => (
              <a
                key={c.name}
                href={basescan(c.address)}
                className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-5 py-4 hover:bg-tint"
              >
                <span>
                  <span className="font-semibold">{c.name}</span>
                  <span className="ml-3 text-sm text-muted">{c.role}</span>
                </span>
                <span className="num text-sm text-accent-ink">{short(c.address)}</span>
              </a>
            ))}
          </div>
        </div>
      </section>

      <section className="mt-24 mb-8 rounded-3xl bg-tint px-6 py-14 sm:px-12">
        <h2 className="max-w-[24ch] text-3xl font-semibold tracking-tight sm:text-4xl">
          Use the app, or build on the same contracts.
        </h2>
        <p className="mt-4 max-w-[56ch] leading-relaxed text-muted">
          Everything here is MIT licensed: the Solidity contracts, the TypeScript SDK, the API, the MCP server, the
          AgentKit provider and the Bankr skill. Trading is unavailable to US persons.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/markets" className="rounded-lg bg-accent px-5 py-3 font-medium text-white hover:bg-accent-hover">
            Open the app
          </Link>
          <a
            href={GITHUB}
            className="rounded-lg border border-line bg-surface px-5 py-3 font-medium hover:border-accent"
          >
            Read the code
          </a>
        </div>
      </section>
    </div>
  );
}

const PARTNERS = [
  { name: "Base", role: "Mainnet, Base Account", logo: "base", href: "https://base.org" },
  { name: "Coinbase", role: "Tokenized stocks", logo: "/logos/coinbase.svg", href: "https://www.coinbase.com" },
  { name: "Chainlink", role: "NAV price feeds", logo: "/logos/chainlink.svg", href: "https://chain.link" },
  { name: "Aerodrome", role: "Swaps and TWAPs", logo: "/logos/aerodrome.png", href: "https://aerodrome.finance" },
  { name: "Morpho", role: "Lending market", logo: "/logos/morpho.png", href: "https://morpho.org" },
  { name: "Bankr", role: "Agent skill", logo: "/logos/bankr.png", href: "https://bankr.bot" },
];

const TOOLS = [
  {
    name: "@base-stocks/sdk",
    logo: "/logos/npm.svg",
    badge: "npm",
    href: "https://www.npmjs.com/package/@base-stocks/sdk",
    body: "TypeScript and viem. Lists every tokenized stock, reads balances with share multipliers, prices from the feed or the pool with staleness checks, and reads baskets and past feed prices.",
    cmd: "npm i @base-stocks/sdk viem",
  },
  {
    name: "@base-stocks/mcp",
    logo: "/logos/mcp.svg",
    badge: "npm",
    href: "https://www.npmjs.com/package/@base-stocks/mcp",
    body: "An MCP server for Claude and other agents: nine tools for stocks, prices, portfolios, baskets, mint previews and corporate actions.",
    cmd: "claude mcp add base-stocks -- npx -y @base-stocks/mcp",
  },
  {
    name: "AgentKit provider",
    logo: "/logos/coinbase.svg",
    badge: "GitHub",
    href: `${GITHUB}/tree/main/packages/agentkit`,
    body: "Coinbase AgentKit actions: price any stock, read a portfolio, and quote, buy or sell baskets with USDC from the agent's wallet.",
    cmd: "actionProviders: [baseStocksActionProvider()]",
  },
  {
    name: "Bankr skill",
    logo: "/logos/bankr.png",
    badge: "Submitted",
    href: "https://github.com/BankrBot/skills/pull/921",
    body: "Lets a Bankr agent price stocks and buy or sell baskets. It returns unsigned transactions after checking the wallet's USDC and gas.",
    cmd: "base-stocks.mjs quote buy 1",
  },
  {
    name: "Public API",
    logo: "/icon.svg",
    href: "https://base-stocks-api.vercel.app/v1/board",
    body: "JSON for the live board, every listing, baskets with 7 and 30 day returns, and mint previews. No key needed.",
    cmd: "curl base-stocks-api.vercel.app/v1/baskets",
  },
  {
    name: "Solidity libraries",
    logo: "/logos/solidity.svg",
    badge: "Foundry",
    href: `${GITHUB}/tree/main/packages/contracts/src`,
    body: "PoolPriceLib for Aerodrome TWAPs, GuardedPriceLib for weekend-safe prices, and B20ForkUtils so fork tests work with B20 precompiles.",
    cmd: "GuardedPriceLib.price(token, feed, pool, params)",
  },
];

function Feature({
  title,
  body,
  fact,
  link,
  flip,
  plain,
  children,
}: {
  title: string;
  body: string;
  fact: string;
  link: { href: string; label: string };
  flip?: boolean;
  plain?: boolean;
  children: React.ReactNode;
}) {
  const external = link.href.startsWith("http");
  return (
    <InView className="grid items-center gap-8 md:grid-cols-2 md:gap-16">
      <div className={flip ? "md:order-2" : ""}>
        <h2 className="max-w-[18ch] text-3xl leading-tight font-semibold tracking-tight sm:text-4xl">{title}</h2>
        <p className="mt-5 max-w-[52ch] leading-relaxed text-muted">{body}</p>
        <p className="mt-5 max-w-[52ch] border-l-2 border-accent pl-4 text-sm leading-relaxed">{fact}</p>
        {external ? (
          <a href={link.href} className="mt-6 inline-block font-medium text-accent-ink hover:underline">
            {link.label}
          </a>
        ) : (
          <Link href={link.href} className="mt-6 inline-block font-medium text-accent-ink hover:underline">
            {link.label}
          </Link>
        )}
      </div>
      <div
        className={`${flip ? "md:order-1" : ""} ${plain ? "" : "rounded-3xl border border-line bg-tint p-4 sm:p-6"}`}
      >
        {children}
      </div>
    </InView>
  );
}
