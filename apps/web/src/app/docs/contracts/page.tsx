import { A, Addr, C, Code, H2, P, Pager, Table, Title } from "@/components/docs/kit";

export const metadata = { title: "Contracts and addresses" };

export default function Contracts() {
  return (
    <>
      <Title lead="Everything is on Base mainnet (chain 8453). No contract has an owner, an admin or an upgrade path.">
        Contracts and addresses
      </Title>

      <H2>Deployments</H2>
      <Table
        head={["Contract", "Address"]}
        rows={[
          ["BasketFactory", <Addr key="1" a="0x370EC470Da0294f938c5eA11Ddf3F69Dac575021" />],
          ["Base Mag7 (bMAG7)", <Addr key="2" a="0xaBf06F7e25E1cAbDB9D25FB80aAcD6D3d25eD0BF" />],
          ["AI Compute (bAI5)", <Addr key="3" a="0xd33a578Dd4b9d406d39DC87a9aBb2b568AC553f5" />],
          ["Frontier (bFRNT)", <Addr key="4" a="0x50DF8465aF54B688b4BdD69Ee032FF20CfdF3D2f" />],
          ["Crypto Balance Sheet (bCRYP)", <Addr key="5" a="0x58f05158650b6096E2D03815889801b91559114A" />],
          ["BasketZap", <Addr key="6" a="0xE0Ac3EAc27f9AB89f28c14b6B0a7329B7Dc398a1" />],
          ["BasketOracle (bMAG7)", <Addr key="7" a="0x896eAb049D3Fba66bf0d4651A42dFe8A779C21E4" />],
          [
            "Morpho market: USDC against bMAG7",
            <A key="8" href="https://app.morpho.org/base/market/0x67df8168c3e814dccb91efa9f89ce3c0351b810d8625b06d09e1ace24c2f45ae">
              0x67df…45ae
            </A>,
          ],
        ]}
      />
      <P>
        Deployment blocks, transactions and post-deploy checks are recorded in{" "}
        <A href="https://github.com/lopeselio/base-stocks/blob/main/docs/deployments.md">docs/deployments.md</A>.
      </P>

      <H2>Contracts</H2>
      <Table
        head={["Contract", "What it does"]}
        rows={[
          [<C key="1">StockBasket</C>, "ERC-20 backed 1:1 by stock tokens; in-kind mint and redeem; display-only nav()"],
          [<C key="2">BasketFactory</C>, "Creates baskets and records which addresses are baskets"],
          [<C key="3">BasketZap</C>, "Buys or sells a whole basket with USDC on Aerodrome Slipstream in one transaction"],
          [<C key="4">BasketOracle</C>, "Guarded price per unit with Chainlink and Morpho Blue interfaces"],
        ]}
      />

      <H2>Solidity libraries</H2>
      <Table
        head={["Library", "Use it for"]}
        rows={[
          [<C key="1">StockPriceLib</C>, "Fresh-or-revert feed prices, values of token amounts, imminent multiplier changes"],
          [<C key="2">PoolPriceLib</C>, "30-minute TWAP in USD per token from any Slipstream USDC pool"],
          [<C key="3">GuardedPriceLib</C>, "Fresh feed, else pool within a band, else revert"],
          [<C key="4">IB20Asset</C>, "Interface for Coinbase stock tokens, including the multiplier"],
          [<><C>B20Mock</C>, <C>B20ForkUtils</C></>, "Testing: a mock token, and running real B20 tokens on a Foundry fork"],
        ]}
      />
      <Code label="Install with Foundry">{`
forge install lopeselio/base-stocks
echo "base-stocks/=lib/base-stocks/packages/contracts/src/" >> remappings.txt
`}</Code>
      <Code label="Solidity">{`
import {StockPriceLib} from "base-stocks/StockPriceLib.sol";

// reverts StalePrice / InvalidPrice / IncompleteRound: never settle against a frozen feed
uint256 usd18 = StockPriceLib.valueOf(NVDAc, NVDA_FEED, amount, 1 days);
if (StockPriceLib.multiplierChangeImminent(NVDAc, 1 hours)) revert CorporateActionWindow();
`}</Code>

      <H2>Fork testing stock tokens</H2>
      <P>
        Coinbase stock tokens are native precompiles, so Foundry and Anvil can&apos;t execute them on a fork.{" "}
        <C>B20ForkUtils.etchLive</C> copies a token&apos;s live state into a local contract you can test against.
      </P>
      <Code label="Solidity">{`
import {B20ForkUtils} from "base-stocks/testing/B20ForkUtils.sol";

function setUp() public {
    vm.createSelectFork(vm.envString("BASE_RPC_URL"));
    B20ForkUtils.etchLive(GOOGLc);           // live symbol, decimals, multiplier, supply
    B20ForkUtils.deal(GOOGLc, alice, 10e8);  // 10 tokens
}
`}</Code>

      <Pager href="/docs/contracts" />
    </>
  );
}
