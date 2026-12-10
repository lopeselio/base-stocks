# Deployments

## Base mainnet (chain 8453)

| Contract | Address |
|---|---|
| BasketFactory | [`0x370EC470Da0294f938c5eA11Ddf3F69Dac575021`](https://basescan.org/address/0x370EC470Da0294f938c5eA11Ddf3F69Dac575021) |
| bMAG7 (StockBasket, "Base Mag7") | [`0xaBf06F7e25E1cAbDB9D25FB80aAcD6D3d25eD0BF`](https://basescan.org/address/0xaBf06F7e25E1cAbDB9D25FB80aAcD6D3d25eD0BF) |
| BasketZap | [`0xE0Ac3EAc27f9AB89f28c14b6B0a7329B7Dc398a1`](https://basescan.org/address/0xE0Ac3EAc27f9AB89f28c14b6B0a7329B7Dc398a1) |
| Morpho Blue market: USDC loans against bMAG7 | id [`0x67df8168…45ae`](https://app.morpho.org/base/market/0x67df8168c3e814dccb91efa9f89ce3c0351b810d8625b06d09e1ace24c2f45ae) |
| BasketOracle (bMAG7 / USD, guarded) | [`0x896eAb049D3Fba66bf0d4651A42dFe8A779C21E4`](https://basescan.org/address/0x896eAb049D3Fba66bf0d4651A42dFe8A779C21E4) |

- Deployed 2026-11-05 in block 53550909 with `script/DeployMag7.s.sol`, for 0.0000311 ETH of gas in total.
- Transactions: [`0x0761ba4d…1273`](https://basescan.org/tx/0x0761ba4dbc8b97b720bd0fec845134cf1a26793d0dea52301d1351e9bff11273) (factory) and
  [`0x1f9cc1e2…79e8`](https://basescan.org/tx/0x1f9cc1e27cbb9d39bed9e37123c6a5397e2b4ec6f241f3cb0f0b0e1e491179e8) (bMAG7).
- bMAG7 composition: 0.1 each of AAPLc, AMZNc, GOOGLc, METAc, MSFTc, NVDAc and TSLAc per basket unit, priced with
  Coinbase Chainlink feeds and a 4-day staleness bound.
- Neither contract has an owner, admin or upgrade path.

First mainnet read: `nav()` = **$257.93** per unit with all feeds fresh. That confirms contracts can call the
native B20 precompiles from Solidity on mainnet.

### BasketZap

- Deployed 2026-12-10 in block 68677188 with `script/DeployZap.s.sol`, for about 0.000011 ETH of gas.
  Transaction: [`0x4177ddfc…a5fc`](https://basescan.org/tx/0x4177ddfc229bfc68af3487ef4cfc37d071b9c2633c17f050ef40c9ff4f3ea5fc).
- Constructor: USDC `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`, Aerodrome Slipstream factory
  `0x9CB220581b91b0C83223012FE69688b92aD07a76`. No owner, no admin, no fees, no upgrade path.
- Verified after deploy: the runtime bytecode matches the compiled contract (immutables masked), and
  `quoteMint` against the live bMAG7 and live pools returned **$243.56 per bMAG7** ($1.22 for 0.005),
  `quoteRedeem` $243.42. The quote runs real exact-output swaps, so B20 transfers out of Slipstream
  pools work on mainnet.

### First mint through BasketZap

- 2026-12-10, block 68681654: **0.005 bMAG7 minted with $1.2176 of USDC**
  ([`0x950bfeb9…cf0c`](https://basescan.org/tx/0x950bfeb9f2d12a976280b40d3c333686ee4ca71d24b0d1965073f8039a77cf0c)),
  against a NAV of $1.2163 (+0.11%). 2.43M gas. The first bMAG7 supply.
- The basket now holds exactly 0.0005 of each of AAPLc, AMZNc, GOOGLc, METAc, MSFTc, NVDAc and TSLAc, and the
  zap holds no USDC afterwards. This is the first end-to-end run against the real B20 precompiles (fork
  tests use `B20Mock`): Slipstream pools paying out B20 tokens, and `StockBasket.mint` pulling them in.
- Done with `scripts/zap-mint.sh`, from a wallet that started with only ETH.

### BasketOracle (bMAG7)

- Deployed 2026-12-11 in block 68712518 with `script/DeployOracle.s.sol`, for 0.0000122 ETH of gas.
  Transaction: [`0x6d723ceb…9bd7`](https://basescan.org/tx/0x6d723ceb7ff6af2565a71e9daafd0ab2a3504dbf19b2d96a6aa46eece2d09bd7).
- Parameters: `maxFeedAge` 26h, `twapWindow` 30 min, `maxDeviationBps` 1000 (10%), `minLiquidity` 1e9,
  `allowPoolOnly` false. It uses the seven Mag7 USDC Slipstream pools listed in `script/DeployOracle.s.sol`.
  No owner, no admin, no upgrade path.
- Verified after deploy: the runtime bytecode matches the compiled contract (immutables masked).
  `navPerUnit()` = **$242.819107436**, equal to `StockBasket.nav()` to the wei, with 0 components priced
  from pools (feeds fresh). `latestRoundData` answered `24281910743` (8 decimals), and Morpho `price()`
  answered `242819107436e18` (USDC raw per bMAG7 raw, 1e36-scaled).

### Morpho Blue market (bMAG7 collateral, USDC loans)

- Created 2026-12-11 in block 68712984 with `script/CreateMorphoMarket.s.sol`, for 0.0000012 ETH of gas.
  Transaction: [`0xe851189b…f4ac`](https://basescan.org/tx/0xe851189b110272bf0f85dd61ac91656d1b22c750ad4e993eb03298d301aaf4ac).
- Market id `0x67df8168c3e814dccb91efa9f89ce3c0351b810d8625b06d09e1ace24c2f45ae`.
- Parameters, read back from `idToMarketParams`: loan token USDC, collateral bMAG7, oracle BasketOracle
  `0x896eAb04…21E4`, IRM AdaptiveCurveIRM `0x46415998…2687`, LLTV 62.5%.
- The market is empty: borrowing starts once someone supplies USDC. On a weekend gap larger than 10% in any
  component, the oracle reverts, which pauses borrowing, collateral withdrawal and liquidations until the
  feeds update.
