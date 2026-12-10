// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test, console2} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {StockBasket} from "../src/StockBasket.sol";
import {BasketOracle} from "../src/BasketOracle.sol";
import {GuardedPriceLib} from "../src/GuardedPriceLib.sol";
import {ICLFactory} from "../src/interfaces/ICLPool.sol";
import {IMorpho, MarketParams} from "../src/interfaces/IMorpho.sol";
import {AggregatorV3Interface} from "../src/interfaces/AggregatorV3Interface.sol";
import {B20ForkUtils} from "../src/testing/B20ForkUtils.sol";

/// @notice A real Morpho Blue market on a Base fork: lend USDC against the live bMAG7, priced by BasketOracle.
///         `BASE_RPC_URL=https://base-rpc.publicnode.com forge test --mc MorphoForkTest -vv`
contract MorphoForkTest is Test {
    IMorpho constant MORPHO = IMorpho(0xBBBBBbbBBb9cC5e90e3b3Af64bdAF62C37EEFFCb);
    address constant USDC = 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913;
    address constant CL_FACTORY = 0x9CB220581b91b0C83223012FE69688b92aD07a76;
    address constant IRM = 0x46415998764C29aB2a25CbeA6254146D50D22687;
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

    MarketParams mp;
    address lender = makeAddr("lender");
    address borrower = makeAddr("borrower");

    function setUp() public {
        string memory rpc = vm.envOr("BASE_RPC_URL", string(""));
        if (bytes(rpc).length == 0) return;
        vm.createSelectFork(rpc);

        StockBasket.Component[] memory comps = BMAG7.components();
        address[] memory pools = new address[](7);
        for (uint256 i; i < 7; ++i) {
            B20ForkUtils.etchLive(comps[i].token);
            pools[i] = POOLS[i];
        }
        BasketOracle oracle = new BasketOracle(
            BMAG7, pools, ICLFactory(CL_FACTORY), USDC, GuardedPriceLib.Params(26 hours, 30 minutes, 1000, 1e9, false)
        );
        mp = MarketParams(USDC, address(BMAG7), address(oracle), IRM, 0.625e18);
        MORPHO.createMarket(mp);

        deal(USDC, lender, 10_000e6);
        vm.startPrank(lender);
        IERC20(USDC).approve(address(MORPHO), type(uint256).max);
        MORPHO.supply(mp, 10_000e6, 0, lender, "");
        vm.stopPrank();

        deal(address(BMAG7), borrower, 10e18); // ~ $2,430 of bMAG7 (test-only balance)
        vm.startPrank(borrower);
        IERC20(address(BMAG7)).approve(address(MORPHO), type(uint256).max);
        MORPHO.supplyCollateral(mp, 10e18, borrower, "");
        vm.stopPrank();
    }

    modifier onlyFork() {
        if (mp.oracle == address(0)) return;
        _;
    }

    function testFork_borrowAgainstBasketUpToLltv() public onlyFork {
        (uint256 navPerUnit,) = BasketOracle(mp.oracle).navPerUnit();
        uint256 collateralUsd6 = navPerUnit * 10 / 1e12; // 10 units, USDC decimals
        uint256 maxBorrow = collateralUsd6 * 625 / 1000;

        vm.startPrank(borrower);
        MORPHO.borrow(mp, maxBorrow * 99 / 100, 0, borrower, borrower);
        assertEq(IERC20(USDC).balanceOf(borrower), maxBorrow * 99 / 100);

        vm.expectRevert(bytes("insufficient collateral"));
        MORPHO.borrow(mp, maxBorrow * 2 / 100, 0, borrower, borrower);
        vm.stopPrank();
        console2.log("borrowed USDC against 10 bMAG7:", maxBorrow * 99 / 100);
    }

    function testFork_weekendBorrowsUsePoolPrices() public onlyFork {
        vm.warp(block.timestamp + 2 days); // feeds frozen; oracle prices from Aerodrome TWAPs
        vm.prank(borrower);
        MORPHO.borrow(mp, 1_000e6, 0, borrower, borrower);
        assertEq(IERC20(USDC).balanceOf(borrower), 1_000e6);
    }

    function testFork_weekendGapPausesBorrowing() public onlyFork {
        StockBasket.Component[] memory comps = BMAG7.components();
        address nvdaFeed = comps[5].feed;
        (uint80 r, int256 a,, uint256 t, uint80 ar) = AggregatorV3Interface(nvdaFeed).latestRoundData();
        vm.mockCall(
            nvdaFeed,
            abi.encodeWithSelector(AggregatorV3Interface.latestRoundData.selector),
            abi.encode(r, a * 13 / 10, t, t, ar)
        );
        vm.warp(block.timestamp + 2 days);
        vm.prank(borrower);
        vm.expectPartialRevert(GuardedPriceLib.PriceOutOfBand.selector);
        MORPHO.borrow(mp, 1_000e6, 0, borrower, borrower);
    }
}
