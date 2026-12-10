// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Script, console2} from "forge-std/Script.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {BasketZap} from "../src/BasketZap.sol";
import {ICLFactory} from "../src/interfaces/ICLPool.sol";

/// @notice Deploys BasketZap (buy/sell any StockBasket with USDC via Aerodrome Slipstream) on Base mainnet.
/// Dry run:  forge script script/DeployZap.s.sol --rpc-url $BASE_RPC_URL
/// Deploy:   forge script script/DeployZap.s.sol --rpc-url $BASE_RPC_URL --account <keystore> --broadcast
contract DeployZap is Script {
    address constant USDC = 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913;
    address constant CL_FACTORY = 0x9CB220581b91b0C83223012FE69688b92aD07a76;

    function run() external returns (BasketZap zap) {
        vm.startBroadcast();
        zap = new BasketZap(IERC20(USDC), ICLFactory(CL_FACTORY));
        vm.stopBroadcast();
        console2.log("BasketZap:", address(zap));
    }
}
