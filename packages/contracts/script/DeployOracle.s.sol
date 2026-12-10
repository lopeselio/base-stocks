// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Script, console2} from "forge-std/Script.sol";
import {StockBasket} from "../src/StockBasket.sol";
import {BasketOracle} from "../src/BasketOracle.sol";
import {GuardedPriceLib} from "../src/GuardedPriceLib.sol";
import {ICLFactory} from "../src/interfaces/ICLPool.sol";

/// @notice Deploys a BasketOracle (Chainlink AggregatorV3 + Morpho Blue `price()`) for bMAG7 on Base mainnet.
/// Dry run:  forge script script/DeployOracle.s.sol --rpc-url $BASE_RPC_URL
/// Deploy:   forge script script/DeployOracle.s.sol --rpc-url $BASE_RPC_URL --account <keystore> --broadcast
contract DeployOracle is Script {
    address constant USDC = 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913;
    address constant CL_FACTORY = 0x9CB220581b91b0C83223012FE69688b92aD07a76;
    address constant BMAG7 = 0xaBf06F7e25E1cAbDB9D25FB80aAcD6D3d25eD0BF;

    function run() external returns (BasketOracle oracle) {
        // bMAG7 component order: AAPL, AMZN, GOOGL, META, MSFT, NVDA, TSLA (USDC pools, tick spacing 10).
        address[] memory pools = new address[](7);
        pools[0] = 0xF5FCB9CDAFcE67d50AfEf298F88E709d2B946BA6;
        pools[1] = 0x532e0F46d1e528507FC9454d5847C231f23bDDf6;
        pools[2] = 0x16c70F04C3080a127486Cdf5a4C33c066bBF47C3;
        pools[3] = 0xd072410fa13D242e1d53721Bcf7AF02e3455DC96;
        pools[4] = 0x2740C0faAb738F6e346e545fDE02aEF9B1A01ee7;
        pools[5] = 0xF668e21993f0ACd7ab00BB1cFbAeD0df28A3C8EC;
        pools[6] = 0x7A33000372f3F028f074182CCb9d16cBEEfBF920;

        GuardedPriceLib.Params memory p = GuardedPriceLib.Params({
            maxFeedAge: 26 hours, // 24h heartbeat + slack; older means markets are closed
            twapWindow: 30 minutes,
            maxDeviationBps: 1000, // pause if a stock moves >10% from its last NAV while markets are closed
            minLiquidity: 1e9,
            allowPoolOnly: false
        });

        vm.startBroadcast();
        oracle = new BasketOracle(StockBasket(BMAG7), pools, ICLFactory(CL_FACTORY), USDC, p);
        vm.stopBroadcast();
        console2.log("BasketOracle:", address(oracle));
    }
}
