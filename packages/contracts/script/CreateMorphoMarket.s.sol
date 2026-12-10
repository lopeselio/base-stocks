// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Script, console2} from "forge-std/Script.sol";
import {IMorpho, MarketParams} from "../src/interfaces/IMorpho.sol";

/// @notice Creates a Morpho Blue market on Base: lend USDC against bMAG7, priced by BasketOracle.
///         Permissionless; costs gas only. The market is empty until someone supplies USDC.
/// Dry run:  ORACLE=0x… forge script script/CreateMorphoMarket.s.sol --rpc-url $BASE_RPC_URL
/// Create:   ORACLE=0x… forge script script/CreateMorphoMarket.s.sol --rpc-url $BASE_RPC_URL --account <keystore> --broadcast
contract CreateMorphoMarket is Script {
    IMorpho constant MORPHO = IMorpho(0xBBBBBbbBBb9cC5e90e3b3Af64bdAF62C37EEFFCb);
    address constant USDC = 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913;
    address constant BMAG7 = 0xaBf06F7e25E1cAbDB9D25FB80aAcD6D3d25eD0BF;
    address constant ADAPTIVE_CURVE_IRM = 0x46415998764C29aB2a25CbeA6254146D50D22687;
    /// @dev 62.5%: conservative for collateral whose prices gap over weekends (Aave uses 65–79% for single stocks).
    uint256 constant LLTV = 0.625e18;

    function run() external returns (bytes32 id) {
        MarketParams memory mp = MarketParams({
            loanToken: USDC,
            collateralToken: BMAG7,
            oracle: vm.envAddress("ORACLE"),
            irm: ADAPTIVE_CURVE_IRM,
            lltv: LLTV
        });
        id = keccak256(abi.encode(mp));
        vm.startBroadcast();
        MORPHO.createMarket(mp);
        vm.stopBroadcast();
        console2.log("Morpho market id:");
        console2.logBytes32(id);
    }
}
