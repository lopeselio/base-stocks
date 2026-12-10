// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {GuardedPriceLib} from "../src/GuardedPriceLib.sol";
import {MockFeed} from "./mocks/MockFeed.sol";
import {MockB20} from "./mocks/MockB20.sol";
import {MockCLPool, MockUSDC} from "./mocks/MockCLPool.sol";

contract GuardHarness {
    function price(address token, address feed, address pool, GuardedPriceLib.Params memory p)
        external
        view
        returns (uint256, GuardedPriceLib.Source)
    {
        return GuardedPriceLib.price(token, feed, pool, p);
    }

    function tryPrice(address token, address feed, address pool, GuardedPriceLib.Params memory p)
        external
        view
        returns (bool, uint256, GuardedPriceLib.Source)
    {
        return GuardedPriceLib.tryPrice(token, feed, pool, p);
    }
}

contract GuardedPriceLibTest is Test {
    // token0 = USDC (6dp), token1 = stock (8dp). Tick -6932 => 1.0001^-6932 ~= 0.5 raw stock per raw USDC
    // => 1e8 / 0.5 / 1e6 = $200.0036 per stock.
    int24 constant TICK_200 = -6932;
    uint256 constant POOL_200 = 200.0036e18;

    GuardHarness h = new GuardHarness();
    MockB20 stock = new MockB20();
    MockUSDC usdc = new MockUSDC();
    MockFeed feed = new MockFeed();
    MockCLPool pool;

    GuardedPriceLib.Params p = GuardedPriceLib.Params({
        maxFeedAge: 26 hours,
        twapWindow: 30 minutes,
        maxDeviationBps: 1000, // 10%
        minLiquidity: 1,
        allowPoolOnly: false
    });

    function setUp() public {
        vm.warp(30 days);
        pool = new MockCLPool(address(usdc), address(stock), TICK_200);
        feed.set(195e8, block.timestamp); // $195
    }

    function test_freshFeedWins() public view {
        (uint256 px, GuardedPriceLib.Source src) = h.price(address(stock), address(feed), address(pool), p);
        assertEq(px, 195e18);
        assertEq(uint8(src), uint8(GuardedPriceLib.Source.Feed));
    }

    function test_weekendUsesPoolInsideBand() public {
        vm.warp(block.timestamp + 2 days); // feed frozen since Friday
        (uint256 px, GuardedPriceLib.Source src) = h.price(address(stock), address(feed), address(pool), p);
        assertApproxEqRel(px, POOL_200, 1e12);
        assertEq(uint8(src), uint8(GuardedPriceLib.Source.Pool));
    }

    function test_weekendRevertsOutsideBand() public {
        feed.set(150e8, block.timestamp); // Friday close $150, pool now ~$200 (+33%)
        vm.warp(block.timestamp + 2 days);
        vm.expectPartialRevert(GuardedPriceLib.PriceOutOfBand.selector);
        h.price(address(stock), address(feed), address(pool), p);

        (bool ok,,) = h.tryPrice(address(stock), address(feed), address(pool), p);
        assertFalse(ok);
    }

    function test_thinPoolIsIgnored() public {
        vm.warp(block.timestamp + 2 days);
        pool.setLiquidity(0);
        vm.expectRevert(abi.encodeWithSelector(GuardedPriceLib.NoSafePrice.selector, address(stock)));
        h.price(address(stock), address(feed), address(pool), p);
    }

    function test_shortPoolHistoryIsIgnored() public {
        vm.warp(block.timestamp + 2 days);
        pool.setShortHistory(true);
        vm.expectRevert(abi.encodeWithSelector(GuardedPriceLib.NoSafePrice.selector, address(stock)));
        h.price(address(stock), address(feed), address(pool), p);
    }

    function test_noFeedNeedsOptIn() public {
        vm.expectRevert(abi.encodeWithSelector(GuardedPriceLib.NoSafePrice.selector, address(stock)));
        h.price(address(stock), address(0), address(pool), p);

        p.allowPoolOnly = true;
        (uint256 px, GuardedPriceLib.Source src) = h.price(address(stock), address(0), address(pool), p);
        assertApproxEqRel(px, POOL_200, 1e12);
        assertEq(uint8(src), uint8(GuardedPriceLib.Source.Pool));
    }

    /// @dev A reverting feed counts as no feed: no band check is possible, so the pool needs opt-in.
    function test_brokenFeedIsTreatedAsMissing() public {
        feed.breakIt();
        vm.expectRevert(abi.encodeWithSelector(GuardedPriceLib.NoSafePrice.selector, address(stock)));
        h.price(address(stock), address(feed), address(pool), p);

        p.allowPoolOnly = true;
        (, GuardedPriceLib.Source src) = h.price(address(stock), address(feed), address(pool), p);
        assertEq(uint8(src), uint8(GuardedPriceLib.Source.Pool));
    }

    function test_nothingAtAll() public {
        vm.expectRevert(abi.encodeWithSelector(GuardedPriceLib.NoSafePrice.selector, address(stock)));
        h.price(address(stock), address(0), address(0), p);
    }

    /// @dev Whatever the move, a stale-feed answer is either inside the band or a revert.
    function testFuzz_bandHolds(int24 tick) public {
        tick = int24(bound(int256(tick), -20_000, 5_000));
        pool.setTick(tick);
        vm.warp(block.timestamp + 2 days);
        (bool ok, uint256 px,) = h.tryPrice(address(stock), address(feed), address(pool), p);
        if (ok) assertApproxEqAbs(px, 195e18, 195e18 * 1000 / 10_000);
    }
}
