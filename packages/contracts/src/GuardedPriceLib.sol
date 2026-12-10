// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {AggregatorV3Interface} from "./interfaces/AggregatorV3Interface.sol";
import {ICLPool} from "./interfaces/ICLPool.sol";
import {PoolPriceLib} from "./PoolPriceLib.sol";

/// @title GuardedPriceLib
/// @notice One price for a tokenized stock that is safe to lend, liquidate or settle against at any hour.
/// @dev The weekend problem: Coinbase NAV feeds hold Friday's close until Sunday evening, while the
///      stock tokens keep trading 24/7 on Aerodrome. A lender reading the frozen feed lets borrowers
///      walk away from positions that the market has already repriced. A lender reading the pool
///      alone can be pushed around by a thin pool.
///
///      The guard:
///      1. Fresh NAV feed: use it (source Feed).
///      2. Feed frozen or missing: use the pool TWAP (source Pool), but only if the pool has at least
///         `minLiquidity` in range and, when a last feed value exists, the TWAP is within
///         `maxDeviationBps` of it. Otherwise revert with `PriceOutOfBand` or `NoSafePrice`.
///
///      Reverting is deliberate: it is better for a lending market to pause borrows and liquidations
///      for a weekend than to act on a price nobody can arbitrage. All prices are USD per ONE whole
///      token in 18 decimals. USDC is treated as $1.
library GuardedPriceLib {
    struct Params {
        /// @notice Seconds after which the feed counts as frozen (e.g. 26 hours: 24h heartbeat + slack).
        uint256 maxFeedAge;
        /// @notice TWAP window in seconds (e.g. 1800).
        uint32 twapWindow;
        /// @notice Max distance between the pool TWAP and the last feed value, in bps (e.g. 1000 = 10%).
        uint16 maxDeviationBps;
        /// @notice Minimum in-range pool liquidity to trust the pool at all.
        uint128 minLiquidity;
        /// @notice Allow a pool-only price for stocks with no feed (no band check is possible).
        bool allowPoolOnly;
    }

    enum Source {
        Feed,
        Pool
    }

    error NoSafePrice(address token);
    error PriceOutOfBand(address token, uint256 poolPrice, uint256 feedPrice);

    /// @notice Guarded USD price (18 decimals) of one whole `token`. Reverts when no safe price exists.
    /// @param feed Chainlink NAV feed, or address(0).
    /// @param pool Aerodrome Slipstream token/USDC pool, or address(0).
    function price(address token, address feed, address pool, Params memory p)
        internal
        view
        returns (uint256 usd, Source src)
    {
        (bool hasFeed, uint256 feedUsd, uint256 updatedAt) = _readFeed(feed);
        if (hasFeed && block.timestamp <= updatedAt + p.maxFeedAge) return (feedUsd, Source.Feed);

        (bool hasPool, uint256 poolUsd) = _readPool(token, pool, p);
        if (!hasPool) revert NoSafePrice(token);

        if (hasFeed) {
            uint256 diff = poolUsd > feedUsd ? poolUsd - feedUsd : feedUsd - poolUsd;
            if (diff * 10_000 > feedUsd * p.maxDeviationBps) revert PriceOutOfBand(token, poolUsd, feedUsd);
        } else if (!p.allowPoolOnly) {
            revert NoSafePrice(token);
        }
        return (poolUsd, Source.Pool);
    }

    /// @notice `price` that returns ok=false instead of reverting.
    function tryPrice(address token, address feed, address pool, Params memory p)
        internal
        view
        returns (bool ok, uint256 usd, Source src)
    {
        (bool hasFeed, uint256 feedUsd, uint256 updatedAt) = _readFeed(feed);
        if (hasFeed && block.timestamp <= updatedAt + p.maxFeedAge) return (true, feedUsd, Source.Feed);
        (bool hasPool, uint256 poolUsd) = _readPool(token, pool, p);
        if (!hasPool) return (false, 0, Source.Pool);
        if (hasFeed) {
            uint256 diff = poolUsd > feedUsd ? poolUsd - feedUsd : feedUsd - poolUsd;
            if (diff * 10_000 > feedUsd * p.maxDeviationBps) return (false, poolUsd, Source.Pool);
        } else if (!p.allowPoolOnly) {
            return (false, 0, Source.Pool);
        }
        return (true, poolUsd, Source.Pool);
    }

    /// @dev Last positive, complete feed answer scaled to 18 decimals, whatever its age.
    function _readFeed(address feed) private view returns (bool ok, uint256 usd, uint256 updatedAt) {
        if (feed == address(0)) return (false, 0, 0);
        try AggregatorV3Interface(feed).latestRoundData() returns (
            uint80 roundId, int256 answer, uint256, uint256 _updatedAt, uint80 answeredInRound
        ) {
            if (answer <= 0 || _updatedAt == 0 || answeredInRound < roundId) return (false, 0, 0);
            uint8 dec = AggregatorV3Interface(feed).decimals();
            usd = dec <= 18 ? uint256(answer) * 10 ** (18 - dec) : uint256(answer) / 10 ** (dec - 18);
            return (true, usd, _updatedAt);
        } catch {
            return (false, 0, 0);
        }
    }

    function _readPool(address token, address pool, Params memory p) private view returns (bool ok, uint256 usd) {
        if (pool == address(0) || pool.code.length == 0) return (false, 0);
        try ICLPool(pool).liquidity() returns (uint128 liq) {
            if (liq < p.minLiquidity || liq == 0) return (false, 0);
        } catch {
            return (false, 0);
        }
        (bool okTick, int24 tick) = PoolPriceLib.tryTwapTick(pool, p.twapWindow);
        if (!okTick) return (false, 0);
        return (true, PoolPriceLib.usdPerTokenAtTick(pool, token, tick));
    }
}
