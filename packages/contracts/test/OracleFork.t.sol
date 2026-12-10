// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test, console2} from "forge-std/Test.sol";
import {StockBasket} from "../src/StockBasket.sol";
import {BasketOracle} from "../src/BasketOracle.sol";
import {GuardedPriceLib} from "../src/GuardedPriceLib.sol";
import {ICLFactory} from "../src/interfaces/ICLPool.sol";
import {AggregatorV3Interface} from "../src/interfaces/AggregatorV3Interface.sol";
import {B20ForkUtils} from "../src/testing/B20ForkUtils.sol";

/// @notice BasketOracle over the LIVE bMAG7, Chainlink feeds and Aerodrome pools.
///         `BASE_RPC_URL=https://base-rpc.publicnode.com forge test --mc OracleForkTest -vv`
contract OracleForkTest is Test {
    address constant USDC = 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913;
    address constant CL_FACTORY = 0x9CB220581b91b0C83223012FE69688b92aD07a76;
    StockBasket constant BMAG7 = StockBasket(0xaBf06F7e25E1cAbDB9D25FB80aAcD6D3d25eD0BF);

    address[7] POOLS = [
        0xF5FCB9CDAFcE67d50AfEf298F88E709d2B946BA6,
        0x532e0F46d1e528507FC9454d5847C231f23bDDf6,
        0x16c70F04C3080a127486Cdf5a4C33c066bBF47C3,
        0xd072410fa13D242e1d53721Bcf7AF02e3455DC96,
        0x2740C0faAb738F6e346e545fDE02aEF9B1A01ee7,
        0xF668e21993f0ACd7ab00BB1cFbAeD0df28A3C8EC,
        0x7A33000372f3F028f074182CCb9d16cBEEfBF920
    ];

    BasketOracle oracle;

    function setUp() public {
        string memory rpc = vm.envOr("BASE_RPC_URL", string(""));
        if (bytes(rpc).length == 0) return;
        vm.createSelectFork(rpc);

        StockBasket.Component[] memory comps = BMAG7.components();
        address[] memory pools = new address[](7);
        for (uint256 i; i < 7; ++i) {
            B20ForkUtils.etchLive(comps[i].token); // the oracle reads decimals()
            pools[i] = POOLS[i];
        }
        oracle = new BasketOracle(
            BMAG7,
            pools,
            ICLFactory(CL_FACTORY),
            USDC,
            GuardedPriceLib.Params({
                maxFeedAge: 26 hours,
                twapWindow: 30 minutes,
                maxDeviationBps: 1000,
                minLiquidity: 1e9,
                allowPoolOnly: false
            })
        );
    }

    modifier onlyFork() {
        if (address(oracle) == address(0)) return;
        _;
    }

    function testFork_weekdayMatchesBasketNav() public onlyFork {
        (uint256 nav, bool fresh) = BMAG7.nav();
        vm.assume(fresh); // skip if this block happens to be off-hours
        (uint256 usd, uint256 poolPriced) = oracle.navPerUnit();
        assertEq(poolPriced, 0, "all from fresh feeds");
        assertEq(usd, nav, "same as StockBasket.nav()");

        (, int256 answer,, uint256 updatedAt,) = oracle.latestRoundData();
        assertEq(uint256(answer), nav / 1e10, "8-decimal Chainlink answer");
        assertEq(updatedAt, block.timestamp);
        assertEq(oracle.price(), nav * 1e6, "Morpho price: USDC raw per basket raw, 1e36-scaled");
        console2.log(oracle.description(), uint256(answer));
    }

    function testFork_weekendSwitchesToPools() public onlyFork {
        (uint256 friday,) = BMAG7.nav();
        vm.warp(block.timestamp + 2 days); // every feed is now older than 26h
        (uint256 usd, uint256 poolPriced) = oracle.navPerUnit();
        assertEq(poolPriced, 7, "all from pools");
        assertApproxEqRel(usd, friday, 0.02e18, "pools agree with the last NAV within 2%");
        console2.log("weekend NAV (pools):", usd / 1e14, "friday NAV:", friday / 1e14);
    }

    function testFork_weekendCrashBeyondBandPauses() public onlyFork {
        StockBasket.Component[] memory comps = BMAG7.components();
        address nvdaFeed = comps[5].feed;
        (uint80 r, int256 a,, uint256 t, uint80 ar) = AggregatorV3Interface(nvdaFeed).latestRoundData();
        // Pretend NVDA closed Friday 30% higher than where the pool trades now.
        vm.mockCall(
            nvdaFeed,
            abi.encodeWithSelector(AggregatorV3Interface.latestRoundData.selector),
            abi.encode(r, a * 13 / 10, t, t, ar)
        );
        vm.warp(block.timestamp + 2 days);
        vm.expectPartialRevert(GuardedPriceLib.PriceOutOfBand.selector);
        oracle.latestRoundData();
    }

    function testFork_rejectsForeignPool() public onlyFork {
        address[] memory pools = new address[](7);
        for (uint256 i; i < 7; ++i) {
            pools[i] = POOLS[i];
        }
        pools[0] = POOLS[1];
        GuardedPriceLib.Params memory p;
        vm.expectRevert(abi.encodeWithSelector(BasketOracle.InvalidPool.selector, POOLS[1]));
        new BasketOracle(BMAG7, pools, ICLFactory(CL_FACTORY), USDC, p);
    }
}
