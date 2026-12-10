// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test, console2} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {StockBasket} from "../src/StockBasket.sol";
import {BasketZap} from "../src/BasketZap.sol";
import {PoolPriceLib} from "../src/PoolPriceLib.sol";
import {StockPriceLib} from "../src/StockPriceLib.sol";
import {ICLFactory} from "../src/interfaces/ICLPool.sol";
import {B20ForkUtils} from "../src/testing/B20ForkUtils.sol";

contract PriceHarness {
    function twapUsd(address pool, address token, uint32 window) external view returns (uint256) {
        return PoolPriceLib.twapUsdPerToken(pool, token, window);
    }

    /// @dev Feed value of 1 whole token in 18dp, ignoring staleness (the feed may be frozen off-hours).
    function feedUsd(address feed) external view returns (uint256) {
        (, uint256 price,) = StockPriceLib.tryFreshPrice(feed, 365 days);
        return price * 1e10;
    }
}

/// @notice BasketZap and PoolPriceLib against the LIVE bMAG7 basket and Aerodrome Slipstream pools.
///         `BASE_RPC_URL=https://base-rpc.publicnode.com forge test --mc ZapForkTest -vv`
contract ZapForkTest is Test {
    address constant USDC = 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913;
    address constant CL_FACTORY = 0x9CB220581b91b0C83223012FE69688b92aD07a76;
    StockBasket constant BMAG7 = StockBasket(0xaBf06F7e25E1cAbDB9D25FB80aAcD6D3d25eD0BF);

    // bMAG7 component order: AAPL, AMZN, GOOGL, META, MSFT, NVDA, TSLA. All USDC pools, tick spacing 10.
    address[7] POOLS = [
        0xF5FCB9CDAFcE67d50AfEf298F88E709d2B946BA6,
        0x532e0F46d1e528507FC9454d5847C231f23bDDf6,
        0x16c70F04C3080a127486Cdf5a4C33c066bBF47C3,
        0xd072410fa13D242e1d53721Bcf7AF02e3455DC96,
        0x2740C0faAb738F6e346e545fDE02aEF9B1A01ee7,
        0xF668e21993f0ACd7ab00BB1cFbAeD0df28A3C8EC,
        0x7A33000372f3F028f074182CCb9d16cBEEfBF920
    ];

    BasketZap zap;
    PriceHarness harness;
    address alice = makeAddr("alice");
    address[] pools;

    function setUp() public {
        string memory rpc = vm.envOr("BASE_RPC_URL", string(""));
        if (bytes(rpc).length == 0) return;
        vm.createSelectFork(rpc);

        StockBasket.Component[] memory comps = BMAG7.components();
        for (uint256 i; i < comps.length; ++i) {
            B20ForkUtils.etchLive(comps[i].token);
            B20ForkUtils.dealLive(comps[i].token, POOLS[i]); // real pool inventory
            pools.push(POOLS[i]);
        }
        zap = new BasketZap(IERC20(USDC), ICLFactory(CL_FACTORY));
        harness = new PriceHarness();
        deal(USDC, alice, 10_000e6);
    }

    modifier onlyFork() {
        if (address(zap) == address(0)) return;
        _;
    }

    function testFork_quoteMintRedeemRoundTrip() public onlyFork {
        uint256 units = 1e18; // 0.1 of each Mag7 stock
        (uint256 quoteIn,) = zap.quoteMint(BMAG7, units, pools);
        console2.log("USDC to buy 1 bMAG7:", quoteIn);

        vm.startPrank(alice);
        IERC20(USDC).approve(address(zap), type(uint256).max);
        uint256 usdcBefore = IERC20(USDC).balanceOf(alice);
        uint256 spent = zap.mintWithUsdc(BMAG7, units, quoteIn * 101 / 100, alice, pools, block.timestamp);
        vm.stopPrank();

        assertEq(spent, quoteIn, "quote matches execution");
        assertEq(IERC20(address(BMAG7)).balanceOf(alice), units, "minted");
        assertEq(IERC20(USDC).balanceOf(alice), usdcBefore - spent, "refunded the slippage buffer");
        assertEq(IERC20(USDC).balanceOf(address(zap)), 0, "zap keeps no USDC");

        // Cost should be close to NAV: within 3% (pool fees + spread). NAV may be stale on weekends.
        (uint256 nav,) = BMAG7.nav();
        console2.log("NAV per unit (18dp):", nav);
        assertApproxEqRel(spent * 1e12, nav, 0.03e18, "zap cost ~ NAV");

        (uint256 quoteOut,) = zap.quoteRedeem(BMAG7, units, pools);
        vm.startPrank(alice);
        IERC20(address(BMAG7)).approve(address(zap), units);
        uint256 got = zap.redeemToUsdc(BMAG7, units, quoteOut, alice, pools, block.timestamp);
        vm.stopPrank();

        console2.log("USDC back for 1 bMAG7:", got);
        assertEq(got, quoteOut, "redeem quote matches execution");
        assertEq(IERC20(address(BMAG7)).balanceOf(alice), 0);
        assertLt(got, spent, "round trip pays fees");
        assertGt(got, spent * 97 / 100, "round trip costs < 3%");
    }

    function testFork_maxUsdcEnforced() public onlyFork {
        (uint256 quoteIn,) = zap.quoteMint(BMAG7, 1e18, pools);
        vm.startPrank(alice);
        IERC20(USDC).approve(address(zap), type(uint256).max);
        vm.expectRevert(abi.encodeWithSelector(BasketZap.MaxUsdcExceeded.selector, quoteIn, quoteIn - 1));
        zap.mintWithUsdc(BMAG7, 1e18, quoteIn - 1, alice, pools, block.timestamp);
        vm.stopPrank();
    }

    function testFork_rejectsForeignPool() public onlyFork {
        address[] memory bad = pools;
        bad[0] = POOLS[1]; // AMZN pool for the AAPL slot
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(BasketZap.InvalidPool.selector, POOLS[1]));
        zap.mintWithUsdc(BMAG7, 1e18, 1_000e6, alice, bad, block.timestamp);
    }

    function testFork_rejectsDirectCallback() public onlyFork {
        vm.expectRevert(BasketZap.UnexpectedCallback.selector);
        zap.uniswapV3SwapCallback(1, -1, abi.encode(false));
    }

    function testFork_twapTracksFeed() public onlyFork {
        StockBasket.Component[] memory comps = BMAG7.components();
        for (uint256 i; i < comps.length; ++i) {
            uint256 twap = harness.twapUsd(POOLS[i], comps[i].token, 30 minutes);
            uint256 feed = harness.feedUsd(comps[i].feed);
            console2.log(i, twap / 1e14, feed / 1e14); // 4dp USD
            assertApproxEqRel(twap, feed, 0.05e18, "pool TWAP within 5% of the NAV feed");
        }
    }
}
