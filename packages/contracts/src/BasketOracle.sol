// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import {AggregatorV3Interface} from "./interfaces/AggregatorV3Interface.sol";
import {ICLPool, ICLFactory} from "./interfaces/ICLPool.sol";
import {StockBasket} from "./StockBasket.sol";
import {GuardedPriceLib} from "./GuardedPriceLib.sol";

/// @notice Morpho Blue oracle interface: loan-token assets per collateral-token asset, scaled by 1e36.
interface IMorphoOracle {
    function price() external view returns (uint256);
}

/// @title BasketOracle
/// @notice Prices one unit of a StockBasket in USD so lending markets can accept it as collateral.
///         Exposes both a Chainlink AggregatorV3 interface (8 decimals) and Morpho Blue's `price()`
///         for a basket/USDC market.
/// @dev Each component is priced with GuardedPriceLib: the NAV feed while it is fresh, the Aerodrome
///      TWAP while markets are closed, and a revert if the TWAP has moved further from the last feed
///      value than `maxDeviationBps`. A revert pauses the market instead of letting it borrow or
///      liquidate against a price nobody can arbitrage.
///
///      `latestRoundData` is computed on read, so `updatedAt` is the current block time. Consumers that
///      add their own staleness check keep working; the safety lives in the revert.
///      Immutable, no owner.
contract BasketOracle is AggregatorV3Interface, IMorphoOracle {
    uint8 public constant decimals = 8;

    StockBasket public immutable basket;
    /// @notice Decimals of the loan token for `price()` (6 for USDC).
    uint8 public immutable loanDecimals;

    uint256 public immutable maxFeedAge;
    uint32 public immutable twapWindow;
    uint16 public immutable maxDeviationBps;
    uint128 public immutable minLiquidity;
    bool public immutable allowPoolOnly;

    address[] private _pools;

    error LengthMismatch();
    error InvalidPool(address pool);

    /// @param pools_ One token/USDC Slipstream pool per component in `basket.components()` order
    ///        (address(0) when a component has none). Checked against `factory`.
    constructor(
        StockBasket basket_,
        address[] memory pools_,
        ICLFactory factory,
        address usdc,
        GuardedPriceLib.Params memory p
    ) {
        StockBasket.Component[] memory comps = basket_.components();
        if (pools_.length != comps.length) revert LengthMismatch();
        for (uint256 i; i < pools_.length; ++i) {
            address pool = pools_[i];
            if (pool == address(0)) continue;
            address t0 = ICLPool(pool).token0();
            address t1 = ICLPool(pool).token1();
            address token = comps[i].token;
            if (!((t0 == token && t1 == usdc) || (t0 == usdc && t1 == token))) revert InvalidPool(pool);
            if (factory.getPool(t0, t1, ICLPool(pool).tickSpacing()) != pool) revert InvalidPool(pool);
        }
        basket = basket_;
        _pools = pools_;
        loanDecimals = IERC20Metadata(usdc).decimals();
        maxFeedAge = p.maxFeedAge;
        twapWindow = p.twapWindow;
        maxDeviationBps = p.maxDeviationBps;
        minLiquidity = p.minLiquidity;
        allowPoolOnly = p.allowPoolOnly;
    }

    function pools() external view returns (address[] memory) {
        return _pools;
    }

    function params() public view returns (GuardedPriceLib.Params memory) {
        return GuardedPriceLib.Params(maxFeedAge, twapWindow, maxDeviationBps, minLiquidity, allowPoolOnly);
    }

    /// @notice USD (18 decimals) per 1e18 basket units. Reverts when any component has no safe price.
    /// @return usd The guarded value.
    /// @return poolPriced Number of components priced from pools (0 = all from fresh feeds).
    function navPerUnit() public view returns (uint256 usd, uint256 poolPriced) {
        StockBasket.Component[] memory comps = basket.components();
        GuardedPriceLib.Params memory p = params();
        for (uint256 i; i < comps.length; ++i) {
            (uint256 px, GuardedPriceLib.Source src) =
                GuardedPriceLib.price(comps[i].token, comps[i].feed, _pools[i], p);
            if (src == GuardedPriceLib.Source.Pool) poolPriced++;
            uint256 scale = 10 ** uint256(IERC20Metadata(comps[i].token).decimals());
            usd += Math.mulDiv(comps[i].unitAmount, px, scale);
        }
    }

    // ------------------------------------------------------------------ Chainlink AggregatorV3

    function description() external view returns (string memory) {
        return string.concat(basket.symbol(), " / USD (guarded NAV)");
    }

    function latestRoundData()
        external
        view
        returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound)
    {
        (uint256 usd,) = navPerUnit();
        roundId = uint80(block.timestamp);
        return (roundId, int256(usd / 1e10), block.timestamp, block.timestamp, roundId);
    }

    // ------------------------------------------------------------------ Morpho Blue

    /// @notice Loan-token (USDC) raw units per raw basket unit, scaled by 1e36.
    function price() external view returns (uint256) {
        (uint256 usd,) = navPerUnit(); // USD 18dp per 1e18 raw basket units
        // raw loan per raw collateral = usd/1e18 * 10^loanDecimals / 1e18; scaled by 1e36:
        return usd * 10 ** uint256(loanDecimals);
    }
}
