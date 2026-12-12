import { A, C, Code, H2, Note, P, Pager, Table, Title } from "@/components/docs/kit";

export const metadata = { title: "Agents: MCP, AgentKit, Bankr" };

export default function Agents() {
  return (
    <>
      <Title lead="Three ways to give an AI agent tokenized stocks: a read-only MCP server, a Coinbase AgentKit action provider that can trade baskets, and a Bankr skill.">
        Agents
      </Title>

      <H2>MCP server</H2>
      <P>
        <C>@base-stocks/mcp</C> gives any MCP client read-only access to stocks and baskets. No tool signs or sends a
        transaction.
      </P>
      <Code label="Claude Code">{`claude mcp add base-stocks -- npx -y @base-stocks/mcp`}</Code>
      <Code label="Claude Desktop (claude_desktop_config.json)">{`
{
  "mcpServers": {
    "base-stocks": {
      "command": "npx",
      "args": ["-y", "@base-stocks/mcp"],
      "env": { "BASE_RPC_URL": "https://mainnet.base.org" }
    }
  }
}
`}</Code>
      <Table
        head={["Tool", "Returns"]}
        rows={[
          [<C key="1">list_stocks</C>, "Search stocks by ticker or company: address, price, multiplier"],
          [<C key="2">get_stock</C>, "One stock's onchain state, feed price with staleness, pool price and the better of the two"],
          [<C key="3">get_prices</C>, "Live prices for every stock with a feed, with stale flags"],
          [<C key="4">get_portfolio</C>, "A wallet's stock positions with shares and USD value"],
          [<C key="5">get_basket</C>, "A basket's holdings, value per unit, freshness, market value and premium"],
          [<C key="6">list_baskets</C>, "Every basket in a factory"],
          [<C key="7">preview_basket_mint</C>, "Exact stock amounts to mint N units"],
          [<C key="8">get_corporate_action</C>, "Dividend or split details by announcement id"],
        ]}
      />
      <P>Try asking: &ldquo;What&apos;s bMAG7 worth and are all its feeds fresh?&rdquo;</P>

      <H2>Coinbase AgentKit</H2>
      <P>
        The AgentKit action provider adds pricing for any stock and buying or selling whole baskets with USDC, from the
        agent&apos;s own wallet. It isn&apos;t published to npm yet; install it from{" "}
        <A href="https://github.com/lopeselio/base-stocks/tree/main/packages/agentkit">packages/agentkit</A>.
      </P>
      <Code label="TypeScript">{`
import { AgentKit } from "@coinbase/agentkit";
import { baseStocksActionProvider } from "@base-stocks/agentkit";

const agentkit = await AgentKit.from({
  walletProvider, // any EvmWalletProvider on base-mainnet
  actionProviders: [baseStocksActionProvider({ slippageBps: 100 })],
});
`}</Code>
      <Table
        head={["Action", "What it does"]}
        rows={[
          [<C key="1">base_stocks_get_price</C>, "Price of any stock: fresh feed, else the pool average, with the premium"],
          [<C key="2">base_stocks_get_portfolio</C>, "A wallet's stocks with shares and USD value"],
          [<C key="3">base_stocks_get_basket</C>, "A basket's holdings, value per unit and premium"],
          [<C key="4">base_stocks_quote_basket_trade</C>, "USDC cost or proceeds of buying or selling units"],
          [<C key="5">base_stocks_buy_basket</C>, "Buy units with USDC in one transaction"],
          [<C key="6">base_stocks_sell_basket</C>, "Sell units for USDC in one transaction"],
        ]}
      />

      <H2>Bankr skill</H2>
      <P>
        The <C>base-stocks</C> Bankr skill lets Bankr agents price any stock and buy or sell bMAG7 with USDC from the
        user&apos;s Bankr wallet. Its script prints unsigned transactions, which the agent submits after one
        confirmation. It is submitted to the{" "}
        <A href="https://github.com/BankrBot/skills/pull/921">Bankr skills repository</A>.
      </P>
      <Code label="Bankr">{`
> what's ORCL worth?
ORCLc: $94.27 (Aerodrome pool, 30-minute average).
> buy 0.01 bMAG7 with USDC
Buy 0.01 bMAG7 for about $2.40 USDC (at most $2.43)? yes/no
`}</Code>

      <Note tone="warn">
        Coinbase tokenized stocks are not offered to US persons. The trade actions say so in their descriptions, and
        agents must act only for eligible users.
      </Note>

      <Pager href="/docs/agents" />
    </>
  );
}
