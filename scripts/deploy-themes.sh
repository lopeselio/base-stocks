#!/usr/bin/env bash
# Deploys three themed, equal-weight baskets through the mainnet BasketFactory with your keystore.
# Every component has a Chainlink NAV feed and an Aerodrome USDC pool, so each basket is buyable with USDC.
#
#   DRY_RUN=1 ./scripts/deploy-themes.sh            # print the plan and estimate gas; sends nothing
#   ACCOUNT=my-wallet ./scripts/deploy-themes.sh    # deploy (asks once before sending)
set -euo pipefail

RPC="${BASE_RPC_URL:-https://mainnet.base.org}"
ACCOUNT="${ACCOUNT:-my-wallet}"
FACTORY=0x370EC470Da0294f938c5eA11Ddf3F69Dac575021
API="${BASE_STOCKS_API:-https://base-stocks-api.vercel.app}"
UNIT_USD=100            # value of one basket unit at deploy time
MAX_PRICE_AGE=345600    # 4 days, same as bMAG7 and the web builder

THEMES=(
  "AI Compute|bAI5|NVDAc SNDKc INTCc MSFTc GOOGLc"
  "Frontier|bFRNT|SPCXc ANTc TSLAc NVDAc"
  "Crypto Balance Sheet|bCRYP|MSTRc CRCLc"
)

BOARD=$(curl -fsS "$API/v1/board")
plan() { # name symbol tickers -> "tokens|units|feeds" as cast array literals
  python3 - "$BOARD" "$UNIT_USD" $3 <<'PY'
import json, sys
board = {r["symbol"]: r for r in json.loads(sys.argv[1])["stocks"]}
usd, syms = float(sys.argv[2]), sys.argv[3:]
rows = []
for s in syms:
    r = board[s]
    assert r.get("pool"), f"{s} has no USDC pool"
    rows.append((r["token"], round(usd / len(syms) / r["price"] * 1e8), r["feed"], r["price"]))
for t, u, f, p in rows:
    print(f"#   {t}  {u/1e8:.8f} tokens  (${p:.2f})", file=sys.stderr)
print("[" + ",".join(t for t, *_ in rows) + "]|[" + ",".join(str(u) for _, u, *_ in rows) + "]|[" + ",".join(f for *_, f, _ in rows) + "]")
PY
}

declare -a ARGS
for t in "${THEMES[@]}"; do
  IFS='|' read -r NAME SYM TICKERS <<<"$t"
  echo "# $NAME ($SYM): $TICKERS" >&2
  P=$(plan "$NAME" "$SYM" "$TICKERS")
  IFS='|' read -r TOKENS UNITS FEEDS <<<"$P"
  ARGS+=("$NAME|$SYM|$TOKENS|$UNITS|$FEEDS")
  GAS=$(cast estimate "$FACTORY" "createBasket(string,string,address[],uint256[],address[],uint256)" \
    "$NAME" "$SYM" "$TOKENS" "$UNITS" "$FEEDS" "$MAX_PRICE_AGE" --rpc-url "$RPC")
  echo "#   estimated gas: $GAS" >&2
done

if [ "${DRY_RUN:-}" = "1" ]; then echo "Dry run: nothing sent." >&2; exit 0; fi
read -r -p "Deploy these ${#ARGS[@]} baskets from keystore '$ACCOUNT'? [y/N] " ok
[ "$ok" = "y" ] || { echo "Cancelled."; exit 1; }

for a in "${ARGS[@]}"; do
  IFS='|' read -r NAME SYM TOKENS UNITS FEEDS <<<"$a"
  echo "== $NAME ($SYM)"
  cast send "$FACTORY" "createBasket(string,string,address[],uint256[],address[],uint256)" \
    "$NAME" "$SYM" "$TOKENS" "$UNITS" "$FEEDS" "$MAX_PRICE_AGE" \
    --rpc-url "$RPC" --account "$ACCOUNT" | grep -E "^(status|transactionHash|blockNumber)"
done
echo "Done. The baskets appear in the app and API automatically (listed from the factory)."
