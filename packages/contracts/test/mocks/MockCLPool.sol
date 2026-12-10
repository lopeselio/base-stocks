// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @dev Slipstream pool stand-in with a constant tick: observe() returns tick * time cumulatives.
contract MockCLPool {
    address public token0;
    address public token1;
    int24 public tickSpacing = 10;
    uint128 public liquidity = 1e12;
    int24 public tick;
    bool public shortHistory;

    constructor(address t0, address t1, int24 tick_) {
        token0 = t0;
        token1 = t1;
        tick = tick_;
    }

    function setTick(int24 t) external {
        tick = t;
    }

    function setLiquidity(uint128 l) external {
        liquidity = l;
    }

    function setShortHistory(bool s) external {
        shortHistory = s;
    }

    function observe(uint32[] calldata ago) external view returns (int56[] memory cums, uint160[] memory spl) {
        require(!shortHistory, "OLD");
        cums = new int56[](ago.length);
        spl = new uint160[](ago.length);
        for (uint256 i; i < ago.length; ++i) {
            cums[i] = int56(tick) * int56(uint56(block.timestamp - ago[i]));
        }
    }
}

contract MockUSDC {
    function decimals() external pure returns (uint8) {
        return 6;
    }
}
