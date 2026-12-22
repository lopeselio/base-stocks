// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {ICLPool, ICLSwapCallback} from "../interfaces/ICLPool.sol";

/// @title PoolQuoteLens
/// @notice Quotes an exact-input swap in any Slipstream pool, whichever factory deployed it.
/// @dev Never deployed: callers put this bytecode at a throwaway address with an eth_call state override
///      and call `quote`. It starts the swap, and the pool's callback reverts with the amounts before any
///      token moves, the same trick as Uniswap's QuoterV2. Aerodrome's QuoterV2 only serves its first CL
///      factory, while the tokenized-stock pools live on a newer one.
contract PoolQuoteLens is ICLSwapCallback {
    uint160 internal constant MIN_SQRT_PRICE_LIMIT = 4295128740;
    uint160 internal constant MAX_SQRT_PRICE_LIMIT = 1461446703485210103244672773810124308346321380000;

    /// @notice Many quotes in one eth_call: `quote` for each (pools[i], tokensIn[i], amountsIn[i]).
    ///         A pool that reverts for another reason gives (0, 0) instead of failing the whole batch.
    function quoteMany(address[] calldata pools, address[] calldata tokensIn, uint256[] calldata amountsIn)
        external
        returns (uint256[] memory amountsInUsed, uint256[] memory amountsOut)
    {
        amountsInUsed = new uint256[](pools.length);
        amountsOut = new uint256[](pools.length);
        for (uint256 i; i < pools.length; ++i) {
            try this.quote(pools[i], tokensIn[i], amountsIn[i]) returns (uint256 a, uint256 b) {
                (amountsInUsed[i], amountsOut[i]) = (a, b);
            } catch {}
        }
    }

    /// @return amountInUsed Raw `tokenIn` the pool would take: less than `amountIn` if it runs out of liquidity.
    /// @return amountOut Raw units of the other token the pool would pay.
    function quote(address pool, address tokenIn, uint256 amountIn)
        public
        returns (uint256 amountInUsed, uint256 amountOut)
    {
        bool zeroForOne = tokenIn == ICLPool(pool).token0();
        try ICLPool(pool).swap(
            address(this),
            zeroForOne,
            int256(amountIn),
            zeroForOne ? MIN_SQRT_PRICE_LIMIT : MAX_SQRT_PRICE_LIMIT,
            ""
        ) {
            revert("PoolQuoteLens: swap did not call back");
        } catch (bytes memory reason) {
            if (reason.length != 64) {
                assembly {
                    revert(add(reason, 32), mload(reason))
                }
            }
            (int256 amount0, int256 amount1) = abi.decode(reason, (int256, int256));
            amountInUsed = uint256(zeroForOne ? amount0 : amount1);
            amountOut = uint256(-(zeroForOne ? amount1 : amount0));
        }
    }

    /// @inheritdoc ICLSwapCallback
    function uniswapV3SwapCallback(int256 amount0Delta, int256 amount1Delta, bytes calldata) external pure {
        assembly {
            let p := mload(0x40)
            mstore(p, amount0Delta)
            mstore(add(p, 32), amount1Delta)
            revert(p, 64)
        }
    }
}
