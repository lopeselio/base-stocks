// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {StockBasket} from "./StockBasket.sol";
import {ICLPool, ICLFactory, ICLSwapCallback} from "./interfaces/ICLPool.sol";

/// @title BasketZap
/// @notice Buy or sell a whole StockBasket with USDC in one transaction, routing each component through
///         an Aerodrome Slipstream stock/USDC pool.
/// @dev - Stateless between calls: it never keeps funds. Leftover USDC is refunded in the same call.
///      - Every pool is checked against the Slipstream factory, so a bad pool list cannot redirect funds.
///      - Buying uses exact-output swaps for the amounts `previewMint` asks for, so the mint always gets
///        exactly what it needs and the user's cost is capped by `maxUsdcIn`.
///      - `quoteMint` / `quoteRedeem` run the same swaps and revert with the result. Call them with
///        eth_call (viem `simulateContract`); they are not `view`.
///      - No owner, no fees, no upgrades.
contract BasketZap is ICLSwapCallback, ReentrancyGuard {
    using SafeERC20 for IERC20;

    /// @dev Uniswap v3 / Slipstream price bounds (MIN_SQRT_RATIO + 1, a value just under MAX_SQRT_RATIO).
    uint160 internal constant MIN_SQRT_PRICE_LIMIT = 4295128740;
    uint160 internal constant MAX_SQRT_PRICE_LIMIT = 1461446703485210103244672773810124308346321380000;

    IERC20 public immutable usdc;
    ICLFactory public immutable factory;

    /// @dev The pool currently allowed to call back. Set only for the duration of one swap.
    address private transient _activePool;
    /// @dev USDC budget for the current `mintWithUsdc` call, enforced in the callback.
    uint256 private transient _usdcMax;
    uint256 private transient _usdcSpent;

    event ZapMint(address indexed caller, address indexed basket, address indexed to, uint256 units, uint256 usdcIn);
    event ZapRedeem(address indexed caller, address indexed basket, address indexed to, uint256 units, uint256 usdcOut);

    error Expired();
    error LengthMismatch();
    error ZeroAmount();
    error InvalidPool(address pool);
    error UnexpectedCallback();
    error InsufficientOutput(address token, uint256 received, uint256 expected);
    error MaxUsdcExceeded(uint256 needed, uint256 max);
    error MinUsdcNotMet(uint256 received, uint256 min);
    /// @dev Thrown on purpose by quote calls to return their result.
    error SwapQuote(uint256 amountIn, uint256 amountOut);

    constructor(IERC20 usdc_, ICLFactory factory_) {
        usdc = usdc_;
        factory = factory_;
    }

    // ------------------------------------------------------------------ buy

    /// @notice Pull up to `maxUsdcIn` USDC, buy every component, mint `units` basket units to `to`, refund
    ///         the rest.
    /// @param pools One Slipstream pool per component, in `basket.components()` order, each pairing the
    ///        component with USDC.
    /// @return usdcIn USDC actually spent.
    function mintWithUsdc(
        StockBasket basket,
        uint256 units,
        uint256 maxUsdcIn,
        address to,
        address[] calldata pools,
        uint256 deadline
    ) external nonReentrant returns (uint256 usdcIn) {
        if (block.timestamp > deadline) revert Expired();
        if (units == 0 || maxUsdcIn == 0) revert ZeroAmount();

        StockBasket.Component[] memory comps = basket.components();
        if (pools.length != comps.length) revert LengthMismatch();
        uint256[] memory need = basket.previewMint(units);
        for (uint256 i; i < comps.length; ++i) {
            _checkPool(pools[i], comps[i].token);
        }

        usdc.safeTransferFrom(msg.sender, address(this), maxUsdcIn);
        _usdcMax = maxUsdcIn;

        for (uint256 i; i < comps.length; ++i) {
            address token = comps[i].token;
            uint256 before = IERC20(token).balanceOf(address(this));
            usdcIn += _swapExactOut(pools[i], need[i]);
            uint256 got = IERC20(token).balanceOf(address(this)) - before;
            if (got < need[i]) revert InsufficientOutput(token, got, need[i]);
            IERC20(token).forceApprove(address(basket), need[i]);
        }
        _usdcMax = 0;
        _usdcSpent = 0;

        basket.mint(units, to);
        if (maxUsdcIn > usdcIn) usdc.safeTransfer(msg.sender, maxUsdcIn - usdcIn);
        emit ZapMint(msg.sender, address(basket), to, units, usdcIn);
    }

    /// @notice USDC needed to buy every component for `units` basket units at current pool prices.
    /// @dev Not view: simulate it with eth_call. Reverts with InsufficientOutput if a pool is too thin.
    function quoteMint(StockBasket basket, uint256 units, address[] calldata pools)
        external
        returns (uint256 usdcIn, uint256[] memory perComponent)
    {
        StockBasket.Component[] memory comps = basket.components();
        if (pools.length != comps.length) revert LengthMismatch();
        uint256[] memory need = basket.previewMint(units);
        perComponent = new uint256[](comps.length);
        for (uint256 i; i < comps.length; ++i) {
            _checkPool(pools[i], comps[i].token);
            (uint256 amountIn, uint256 amountOut) = _quote(pools[i], true, need[i]);
            if (amountOut < need[i]) revert InsufficientOutput(comps[i].token, amountOut, need[i]);
            perComponent[i] = amountIn;
            usdcIn += amountIn;
        }
    }

    // ------------------------------------------------------------------ sell

    /// @notice Pull `units` basket units, redeem them in-kind, sell every component for USDC and send it
    ///         to `to`.
    /// @return usdcOut USDC sent to `to`.
    function redeemToUsdc(
        StockBasket basket,
        uint256 units,
        uint256 minUsdcOut,
        address to,
        address[] calldata pools,
        uint256 deadline
    ) external nonReentrant returns (uint256 usdcOut) {
        if (block.timestamp > deadline) revert Expired();
        if (units == 0) revert ZeroAmount();

        StockBasket.Component[] memory comps = basket.components();
        if (pools.length != comps.length) revert LengthMismatch();
        for (uint256 i; i < comps.length; ++i) {
            _checkPool(pools[i], comps[i].token);
        }

        IERC20(address(basket)).safeTransferFrom(msg.sender, address(this), units);
        uint256[] memory got = basket.redeem(units, address(this));

        for (uint256 i; i < comps.length; ++i) {
            if (got[i] == 0) continue;
            usdcOut += _swapExactIn(pools[i], comps[i].token, got[i]);
        }
        if (usdcOut < minUsdcOut) revert MinUsdcNotMet(usdcOut, minUsdcOut);

        usdc.safeTransfer(to, usdcOut);
        emit ZapRedeem(msg.sender, address(basket), to, units, usdcOut);
    }

    /// @notice USDC received for selling the components of `units` basket units at current pool prices.
    /// @dev Not view: simulate it with eth_call.
    function quoteRedeem(StockBasket basket, uint256 units, address[] calldata pools)
        external
        returns (uint256 usdcOut, uint256[] memory perComponent)
    {
        StockBasket.Component[] memory comps = basket.components();
        if (pools.length != comps.length) revert LengthMismatch();
        uint256[] memory amounts = basket.previewRedeem(units);
        perComponent = new uint256[](comps.length);
        for (uint256 i; i < comps.length; ++i) {
            if (amounts[i] == 0) continue;
            _checkPool(pools[i], comps[i].token);
            (, uint256 amountOut) = _quote(pools[i], false, amounts[i]);
            perComponent[i] = amountOut;
            usdcOut += amountOut;
        }
    }

    // ------------------------------------------------------------------ callback

    /// @inheritdoc ICLSwapCallback
    function uniswapV3SwapCallback(int256 amount0Delta, int256 amount1Delta, bytes calldata data) external {
        if (msg.sender != _activePool) revert UnexpectedCallback();
        bool isQuote = abi.decode(data, (bool));

        (uint256 amountIn, uint256 amountOut, address payToken) = amount0Delta > 0
            ? (uint256(amount0Delta), uint256(-amount1Delta), ICLPool(msg.sender).token0())
            : (uint256(amount1Delta), uint256(-amount0Delta), ICLPool(msg.sender).token1());

        if (isQuote) revert SwapQuote(amountIn, amountOut);
        if (payToken == address(usdc)) {
            uint256 spent = _usdcSpent + amountIn;
            if (spent > _usdcMax) revert MaxUsdcExceeded(spent, _usdcMax);
            _usdcSpent = spent;
        }
        IERC20(payToken).safeTransfer(msg.sender, amountIn);
    }

    // ------------------------------------------------------------------ internals

    function _checkPool(address pool, address token) internal view {
        if (pool.code.length == 0) revert InvalidPool(pool);
        address t0 = ICLPool(pool).token0();
        address t1 = ICLPool(pool).token1();
        address u = address(usdc);
        if (!((t0 == token && t1 == u) || (t0 == u && t1 == token))) revert InvalidPool(pool);
        if (factory.getPool(t0, t1, ICLPool(pool).tickSpacing()) != pool) revert InvalidPool(pool);
    }

    /// @dev Buy exactly `amountOut` of the pool's stock with USDC. Returns USDC paid.
    function _swapExactOut(address pool, uint256 amountOut) internal returns (uint256 usdcPaid) {
        bool zeroForOne = ICLPool(pool).token0() == address(usdc); // USDC in
        _activePool = pool;
        (int256 a0, int256 a1) = ICLPool(pool)
            .swap(
                address(this),
                zeroForOne,
                -int256(amountOut),
                zeroForOne ? MIN_SQRT_PRICE_LIMIT : MAX_SQRT_PRICE_LIMIT,
                abi.encode(false)
            );
        _activePool = address(0);
        usdcPaid = uint256(zeroForOne ? a0 : a1);
    }

    /// @dev Sell exactly `amountIn` of `token` for USDC. Returns USDC received.
    function _swapExactIn(address pool, address token, uint256 amountIn) internal returns (uint256 usdcOut) {
        bool zeroForOne = ICLPool(pool).token0() == token; // stock in
        _activePool = pool;
        (int256 a0, int256 a1) = ICLPool(pool)
            .swap(
                address(this),
                zeroForOne,
                int256(amountIn),
                zeroForOne ? MIN_SQRT_PRICE_LIMIT : MAX_SQRT_PRICE_LIMIT,
                abi.encode(false)
            );
        _activePool = address(0);
        usdcOut = uint256(-(zeroForOne ? a1 : a0));
    }

    /// @dev Run a swap that reverts inside the callback with its amounts.
    ///      buy=true: exact output of `amount` stock for USDC. buy=false: exact input of `amount` stock.
    function _quote(address pool, bool buy, uint256 amount) internal returns (uint256 amountIn, uint256 amountOut) {
        bool usdcIsToken0 = ICLPool(pool).token0() == address(usdc);
        bool zeroForOne = buy ? usdcIsToken0 : !usdcIsToken0;
        _activePool = pool;
        try ICLPool(pool)
            .swap(
                address(this),
                zeroForOne,
                buy ? -int256(amount) : int256(amount),
                zeroForOne ? MIN_SQRT_PRICE_LIMIT : MAX_SQRT_PRICE_LIMIT,
                abi.encode(true)
            ) {
            revert UnexpectedCallback(); // a swap that never called back
        } catch (bytes memory reason) {
            _activePool = address(0);
            if (reason.length != 68 || bytes4(reason) != SwapQuote.selector) {
                assembly ("memory-safe") {
                    revert(add(reason, 32), mload(reason))
                }
            }
            assembly ("memory-safe") {
                amountIn := mload(add(reason, 36))
                amountOut := mload(add(reason, 68))
            }
        }
    }
}
