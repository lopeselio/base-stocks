// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {PoolPriceLib} from "../src/PoolPriceLib.sol";

contract PoolPriceHarness {
    function price(int24 tick) external pure returns (uint256) {
        return PoolPriceLib.tickToPriceWad(tick);
    }
}

contract PoolPriceLibTest is Test {
    PoolPriceHarness h = new PoolPriceHarness();

    function test_tickZeroIsOne() public view {
        assertEq(h.price(0), 1e18);
    }

    function test_knownTicks() public view {
        assertEq(h.price(1), 1.0001e18);
        assertApproxEqAbs(h.price(-1), 999900009999000099, 1);
        // 1.0001^6932 = 2.0000363...; 1.0001^-6932 = 0.4999909...
        assertApproxEqRel(h.price(6932), 2.000036323830947322e18, 1e3);
        assertApproxEqRel(h.price(-6932), 0.499990919207187761e18, 1e3);
        // 1.0001^100000 = 22015.456...
        assertApproxEqRel(h.price(100000), 22015.456048552198645701e18, 1e3);
    }

    function test_revertsOutOfRange() public {
        vm.expectRevert(abi.encodeWithSelector(PoolPriceLib.TickOutOfRange.selector, int24(887273)));
        h.price(887273);
    }

    /// @dev p(t) * p(-t) == 1 and p(t+1) == p(t) * 1.0001, within rounding.
    function testFuzz_inverseAndStep(int24 t) public view {
        t = int24(bound(int256(t), -100_000, 100_000));
        uint256 p = h.price(t);
        uint256 q = h.price(-t);
        assertApproxEqRel(p * q / 1e18, 1e18, 1e5, "p(t) * p(-t) != 1");
        assertApproxEqRel(h.price(t + 1), p * 1.0001e18 / 1e18, 1e5, "step");
        assertGt(h.price(t + 1), p, "monotonic");
    }
}
