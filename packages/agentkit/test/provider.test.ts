import { ViemWalletProvider } from "@coinbase/agentkit";
import { createWalletClient, http } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { base } from "viem/chains";
import { describe, expect, it } from "vitest";
import { baseStocksActionProvider } from "../src/index.js";

// AgentKit wallet providers POST an analytics event to Coinbase on construction; keep tests offline.
(ViemWalletProvider.prototype as unknown as { trackInitialization: () => void }).trackInitialization = () => {};

const wallet = new ViemWalletProvider(
  createWalletClient({
    account: privateKeyToAccount(generatePrivateKey()),
    chain: base,
    transport: http(process.env.BASE_RPC_URL),
  }) as never,
);

const byName = (provider = baseStocksActionProvider()) =>
  Object.fromEntries(provider.getActions(wallet).map((a) => [a.name, a]));

describe("BaseStocksActionProvider", () => {
  it("exposes price, portfolio, basket, quote, buy and sell actions", () => {
    expect(Object.keys(byName()).sort()).toEqual([
      "base_stocks_buy_basket",
      "base_stocks_get_basket",
      "base_stocks_get_portfolio",
      "base_stocks_get_price",
      "base_stocks_quote_basket_trade",
      "base_stocks_sell_basket",
    ]);
  });

  it("supports Base mainnet only", () => {
    const p = baseStocksActionProvider();
    expect(p.supportsNetwork({ protocolFamily: "evm", networkId: "base-mainnet" })).toBe(true);
    expect(p.supportsNetwork({ protocolFamily: "evm", networkId: "base-sepolia" })).toBe(false);
  });

  it("validates inputs with zod", () => {
    const schema = byName().base_stocks_get_basket!.schema;
    expect(schema.safeParse({ basket: "nope" }).success).toBe(false);
    expect(schema.safeParse({}).success).toBe(true);
  });
});

describe.skipIf(!process.env.LIVE)("live: Base mainnet", () => {
  it("prices a stock without a NAV feed from its pool", async () => {
    const out = JSON.parse(await byName().base_stocks_get_price!.invoke({ stock: "ORCL" }));
    expect(out.source).toBe("pool");
    expect(out.priceUsd).toBeGreaterThan(1);
  });

  it("prices NVDA with NAV and market side by side", async () => {
    const out = JSON.parse(await byName().base_stocks_get_price!.invoke({ stock: "NVDAc" }));
    expect(["feed", "pool"]).toContain(out.source);
    expect(Math.abs(out.premiumPct)).toBeLessThan(5);
  });

  it("quotes buying bMAG7 through the deployed BasketZap close to NAV", async () => {
    const out = JSON.parse(await byName().base_stocks_quote_basket_trade!.invoke({ units: "0.005", side: "buy" }));
    expect(out.usdc).toBeGreaterThan(0.5);
    expect(Math.abs(out.vsNavPct)).toBeLessThan(3);
  });

  it("describes bMAG7 with market value", async () => {
    const out = JSON.parse(await byName().base_stocks_get_basket!.invoke({}));
    expect(out.symbol).toBe("bMAG7");
    expect(out.components).toHaveLength(7);
    expect(out.marketPerUnitUsd).toBeGreaterThan(50);
  });
});
