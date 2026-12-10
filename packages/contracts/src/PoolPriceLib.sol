// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import {ICLPool} from "./interfaces/ICLPool.sol";

/// @title PoolPriceLib
/// @notice Market prices for tokenized stocks from Aerodrome Slipstream TWAPs.
/// @dev Why this exists: Coinbase publishes Chainlink NAV feeds for only a handful of the ~490 B20
///      stocks, and those feeds hold their last value from Friday's close to Sunday evening. The
///      stock/USDC pools trade 24/7, so a time-weighted average tick gives a price for every pooled
///      stock and a live weekend price for the rest.
///
///      A pool price is a MARKET price, not a NAV. It can sit at a premium or discount to the
///      underlying share (especially off-hours, when arbitrage through the issuer is closed), and a
///      thin pool can be pushed around. Use a TWAP window long enough to make manipulation expensive,
///      check `liquidity`, and prefer a fresh NAV feed when one exists (`StockPriceLib`).
///
///      The quote token is assumed to be worth exactly $1 (USDC).
library PoolPriceLib {
    uint256 internal constant WAD = 1e18;
    int24 internal constant MAX_TICK = 887272;

    error ZeroWindow();
    error TickOutOfRange(int24 tick);
    error TokenNotInPool(address token, address pool);

    /// @notice Arithmetic-mean tick over the last `window` seconds (rounded toward negative infinity).
    /// @dev Reverts if the pool's observation history is shorter than `window`.
    function twapTick(address pool, uint32 window) internal view returns (int24 tick) {
        if (window == 0) revert ZeroWindow();
        uint32[] memory ago = new uint32[](2);
        ago[0] = window;
        (int56[] memory cumulatives,) = ICLPool(pool).observe(ago);
        int56 delta = cumulatives[1] - cumulatives[0];
        int56 w = int56(uint56(window));
        tick = int24(delta / w);
        if (delta < 0 && delta % w != 0) tick--;
    }

    /// @notice `twapTick` that returns ok=false instead of reverting (short history, not a pool, ...).
    function tryTwapTick(address pool, uint32 window) internal view returns (bool ok, int24 tick) {
        if (window == 0 || pool.code.length == 0) return (false, 0);
        uint32[] memory ago = new uint32[](2);
        ago[0] = window;
        try ICLPool(pool).observe(ago) returns (int56[] memory cumulatives, uint160[] memory) {
            int56 delta = cumulatives[1] - cumulatives[0];
            int56 w = int56(uint56(window));
            tick = int24(delta / w);
            if (delta < 0 && delta % w != 0) tick--;
            return (true, tick);
        } catch {
            return (false, 0);
        }
    }

    /// @notice Current (manipulable) tick. For display only.
    function spotTick(address pool) internal view returns (int24 tick) {
        (, tick,,,,) = ICLPool(pool).slot0();
    }

    /// @notice 1.0001^tick as an 18-decimal fixed-point number (raw token1 per raw token0).
    /// @dev Binary exponentiation over precomputed WAD constants c_i = 1.0001^(2^i). Relative error is
    ///      below 1e-13 for |tick| <= 100,000 (stock/USDC pools trade near |tick| < 50,000). Precision
    ///      degrades for very negative ticks, and results under 1e-18 round to 0.
    function tickToPriceWad(int24 tick) internal pure returns (uint256 price) {
        uint256 absTick = tick < 0 ? uint256(-int256(tick)) : uint256(int256(tick));
        if (absTick > uint256(int256(MAX_TICK))) revert TickOutOfRange(tick);

        price = WAD;
        if (absTick & 0x1 != 0) price = Math.mulDiv(price, 1000100000000000000, WAD);
        if (absTick & 0x2 != 0) price = Math.mulDiv(price, 1000200010000000000, WAD);
        if (absTick & 0x4 != 0) price = Math.mulDiv(price, 1000400060004000100, WAD);
        if (absTick & 0x8 != 0) price = Math.mulDiv(price, 1000800280056007001, WAD);
        if (absTick & 0x10 != 0) price = Math.mulDiv(price, 1001601200560182044, WAD);
        if (absTick & 0x20 != 0) price = Math.mulDiv(price, 1003204964963598015, WAD);
        if (absTick & 0x40 != 0) price = Math.mulDiv(price, 1006420201727613920, WAD);
        if (absTick & 0x80 != 0) price = Math.mulDiv(price, 1012881622445451097, WAD);
        if (absTick & 0x100 != 0) price = Math.mulDiv(price, 1025929181087729344, WAD);
        if (absTick & 0x200 != 0) price = Math.mulDiv(price, 1052530684607338948, WAD);
        if (absTick & 0x400 != 0) price = Math.mulDiv(price, 1107820842039993614, WAD);
        if (absTick & 0x800 != 0) price = Math.mulDiv(price, 1227267018058200482, WAD);
        if (absTick & 0x1000 != 0) price = Math.mulDiv(price, 1506184333613467388, WAD);
        if (absTick & 0x2000 != 0) price = Math.mulDiv(price, 2268591246822644827, WAD);
        if (absTick & 0x4000 != 0) price = Math.mulDiv(price, 5146506245160322223, WAD);
        if (absTick & 0x8000 != 0) price = Math.mulDiv(price, 26486526531474198664, WAD);
        if (absTick & 0x10000 != 0) price = Math.mulDiv(price, 701536087702486644953, WAD);
        if (absTick & 0x20000 != 0) price = Math.mulDiv(price, 492152882348911033633684, WAD);
        if (absTick & 0x40000 != 0) price = Math.mulDiv(price, 242214459604341065650571799094, WAD);
        if (absTick & 0x80000 != 0) {
            price = Math.mulDiv(price, 58667844441422969901301586347865591163491, WAD);
        }

        if (tick < 0) price = Math.mulDiv(WAD, WAD, price);
    }

    /// @notice USD value (18 decimals) of ONE whole `token` at `tick`, in a `token`/USD-stable pool.
    function usdPerTokenAtTick(address pool, address token, int24 tick) internal view returns (uint256) {
        address t0 = ICLPool(pool).token0();
        address t1 = ICLPool(pool).token1();
        if (token != t0 && token != t1) revert TokenNotInPool(token, pool);
        address quote = token == t0 ? t1 : t0;
        uint256 tokenScale = 10 ** uint256(IERC20Metadata(token).decimals());
        uint256 quoteScale = 10 ** uint256(IERC20Metadata(quote).decimals());
        uint256 p = tickToPriceWad(tick); // raw token1 per raw token0, WAD

        if (token == t0) {
            // raw quote per raw token = p
            return Math.mulDiv(p, tokenScale, quoteScale);
        }
        // raw quote per raw token = 1 / p
        return Math.mulDiv(WAD * WAD, tokenScale, p * quoteScale);
    }

    /// @notice TWAP USD value (18 decimals) of ONE whole `token`. Reverts on short history.
    function twapUsdPerToken(address pool, address token, uint32 window) internal view returns (uint256) {
        return usdPerTokenAtTick(pool, token, twapTick(pool, window));
    }

    /// @notice TWAP USD value (18 decimals) of `rawAmount` tokens.
    function twapValueOf(address pool, address token, uint256 rawAmount, uint32 window)
        internal
        view
        returns (uint256)
    {
        uint256 perToken = twapUsdPerToken(pool, token, window);
        return Math.mulDiv(rawAmount, perToken, 10 ** uint256(IERC20Metadata(token).decimals()));
    }
}
