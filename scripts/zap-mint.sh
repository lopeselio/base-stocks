#!/usr/bin/env bash
# Buy StockBasket units with ETH on Base mainnet, starting from a wallet with no USDC:
#   1. swap just enough ETH -> USDC on Uniswap v3 (WETH/USDC 0.05%)
#   2. approve BasketZap for the USDC
#   3. BasketZap.mintWithUsdc: buys every component on Aerodrome, mints the basket, refunds leftover USDC
#
# Uses `cast send`, not `forge script`: forge simulates scripts on a local fork, where B20 stock
# precompiles can't execute (code == 0xef), so any mint would revert before broadcasting.
#
#   BASE_RPC_URL=https://mainnet.base.org ACCOUNT=my-wallet ./scripts/zap-mint.sh
#
# Safe to rerun: it skips the swap when the wallet already holds enough USDC and the approval when
# the allowance is already there. (publicnode.com refuses cast's receipt polling as an "archive
# request", so a step can succeed and still print an error; just run it again.)
#   DRY_RUN=1 ./scripts/zap-mint.sh          # quotes only, sends nothing, needs no keystore
#
# Env: ACCOUNT (foundry keystore, default my-wallet), UNITS (basket units, default 0.005),
#      BASKET (default bMAG7), SLIPPAGE_BPS (default 200), BASE_RPC_URL (required).
set -euo pipefail

RPC=${BASE_RPC_URL:?set BASE_RPC_URL}
ACCOUNT=${ACCOUNT:-my-wallet}
UNITS=${UNITS:-0.005}
SLIPPAGE_BPS=${SLIPPAGE_BPS:-200}
BASKET=${BASKET:-0xaBf06F7e25E1cAbDB9D25FB80aAcD6D3d25eD0BF} # bMAG7

ZAP=0xE0Ac3EAc27f9AB89f28c14b6B0a7329B7Dc398a1
USDC=0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913
WETH=0x4200000000000000000000000000000000000006
UNI_ROUTER=0x2626664c2603336E57B271c5C0b26F421741e481 # Uniswap v3 SwapRouter02
UNI_QUOTER=0x3d4e44Eb1374240CE5F1B871ab261CD16335B76a # Uniswap v3 QuoterV2
# bMAG7 components in order (AAPL, AMZN, GOOGL, META, MSFT, NVDA, TSLA): Aerodrome Slipstream USDC pools.
POOLS="[0xF5FCB9CDAFcE67d50AfEf298F88E709d2B946BA6,0x532e0F46d1e528507FC9454d5847C231f23bDDf6,0x16c70F04C3080a127486Cdf5a4C33c066bBF47C3,0xd072410fa13D242e1d53721Bcf7AF02e3455DC96,0x2740C0faAb738F6e346e545fDE02aEF9B1A01ee7,0xF668e21993f0ACd7ab00BB1cFbAeD0df28A3C8EC,0x7A33000372f3F028f074182CCb9d16cBEEfBF920]"

first() { awk '{print $1}' | head -1; }
usd() { awk -v v="$1" 'BEGIN { printf "$%.4f", v / 1e6 }'; }
eth() { awk -v v="$1" 'BEGIN { printf "%.6f ETH", v / 1e18 }'; }

UNITS_WEI=$(cast to-wei "$UNITS")
SYMBOL=$(cast call "$BASKET" 'symbol()(string)' --rpc-url "$RPC" | tr -d '"')

# 1. Quote the basket in USDC (runs the real swaps in an eth_call).
NEED=$(cast call "$ZAP" 'quoteMint(address,uint256,address[])(uint256,uint256[])' "$BASKET" "$UNITS_WEI" "$POOLS" --rpc-url "$RPC" | first)
MAX_USDC=$(( NEED * (10000 + SLIPPAGE_BPS) / 10000 + 1 ))

# 2. ETH needed to receive MAX_USDC, plus 1% so the swap never comes in under it.
ETH_FOR_MAX=$(cast call "$UNI_QUOTER" 'quoteExactOutputSingle((address,address,uint256,uint24,uint160))(uint256,uint160,uint32,uint256)' \
  "($WETH,$USDC,$MAX_USDC,500,0)" --rpc-url "$RPC" | first)
ETH_IN=$(( ETH_FOR_MAX * 101 / 100 ))

echo "Plan on Base mainnet:"
echo "  buy        $UNITS $SYMBOL ($BASKET)"
echo "  quote      $(usd "$NEED") USDC, max $(usd "$MAX_USDC") with ${SLIPPAGE_BPS} bps slippage"
echo "  swap       $(eth "$ETH_IN") -> >= $(usd "$MAX_USDC") USDC on Uniswap v3"
echo "  then       approve USDC to BasketZap $ZAP, mintWithUsdc (leftover USDC is refunded)"

if [[ -n "${DRY_RUN:-}" ]]; then
  echo "DRY_RUN set: nothing sent."
  exit 0
fi

ME=$(cast wallet address --account "$ACCOUNT")
BAL=$(cast balance "$ME" --rpc-url "$RPC")
USDC_BAL=$(cast call "$USDC" 'balanceOf(address)(uint256)' "$ME" --rpc-url "$RPC" | first)
ALLOWANCE=$(cast call "$USDC" 'allowance(address,address)(uint256)' "$ME" "$ZAP" --rpc-url "$RPC" | first)
echo "  wallet     $ME ($(eth "$BAL"), $(usd "$USDC_BAL") USDC)"

# Resume: enough USDC already (e.g. from an earlier run) -> skip the swap, cap the budget at the balance.
NEED_SWAP=1
if (( USDC_BAL >= NEED * 10050 / 10000 )); then
  NEED_SWAP=0
  (( MAX_USDC > USDC_BAL )) && MAX_USDC=$USDC_BAL
  echo "  resume     already holding enough USDC: skipping the swap, max $(usd "$MAX_USDC")"
fi
NEED_APPROVE=1
(( ALLOWANCE >= MAX_USDC )) && NEED_APPROVE=0

GAS_RESERVE=200000000000000 # 0.0002 ETH for three transactions on Base
if (( NEED_SWAP && BAL < ETH_IN + GAS_RESERVE )); then
  echo "Not enough ETH: need $(eth $(( ETH_IN + GAS_RESERVE ))) including a gas reserve." >&2
  exit 1
fi

read -r -p "Send $(( NEED_SWAP + NEED_APPROVE + 1 )) transaction(s)? [y/N] " ok
[[ "$ok" == "y" || "$ok" == "Y" ]] || { echo "Aborted."; exit 1; }

if (( NEED_SWAP )); then
  echo "swap ETH -> USDC"
  cast send "$UNI_ROUTER" 'exactInputSingle((address,address,uint24,address,uint256,uint256,uint160))' \
    "($WETH,$USDC,500,$ME,$ETH_IN,$MAX_USDC,0)" --value "$ETH_IN" \
    --account "$ACCOUNT" --rpc-url "$RPC" | grep -E "^(status|transactionHash)"
fi

if (( NEED_APPROVE )); then
  echo "approve USDC"
  cast send "$USDC" 'approve(address,uint256)' "$ZAP" "$MAX_USDC" \
    --account "$ACCOUNT" --rpc-url "$RPC" | grep -E "^(status|transactionHash)"
fi

echo "mint $UNITS $SYMBOL"
DEADLINE=$(( $(date +%s) + 1200 ))
cast send "$ZAP" 'mintWithUsdc(address,uint256,uint256,address,address[],uint256)' \
  "$BASKET" "$UNITS_WEI" "$MAX_USDC" "$ME" "$POOLS" "$DEADLINE" \
  --account "$ACCOUNT" --rpc-url "$RPC" | grep -E "^(status|transactionHash)"

echo "Done."
echo "  $SYMBOL balance   $(cast call "$BASKET" 'balanceOf(address)(uint256)' "$ME" --rpc-url "$RPC" | first) (1e18 = 1 unit)"
echo "  $SYMBOL supply    $(cast call "$BASKET" 'totalSupply()(uint256)' --rpc-url "$RPC" | first)"
echo "  USDC left         $(usd "$(cast call "$USDC" 'balanceOf(address)(uint256)' "$ME" --rpc-url "$RPC" | first)")"
