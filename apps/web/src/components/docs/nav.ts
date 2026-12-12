/** Sidebar order for /docs. Pager links follow the same order. */
export const DOCS: { group: string; pages: { href: string; title: string }[] }[] = [
  {
    group: "Using Punnet",
    pages: [
      { href: "/docs", title: "Introduction" },
      { href: "/docs/baskets", title: "How baskets work" },
      { href: "/docs/buy-with-usdc", title: "Buy with USDC" },
      { href: "/docs/weekend-prices", title: "Weekend prices and lending" },
      { href: "/docs/build", title: "Build a basket" },
    ],
  },
  {
    group: "Building on Punnet",
    pages: [
      { href: "/docs/sdk", title: "TypeScript SDK" },
      { href: "/docs/agents", title: "Agents: MCP, AgentKit, Bankr" },
      { href: "/docs/api", title: "Public API" },
      { href: "/docs/contracts", title: "Contracts and addresses" },
    ],
  },
  { group: "More", pages: [{ href: "/docs/faq", title: "FAQ and risks" }] },
];
