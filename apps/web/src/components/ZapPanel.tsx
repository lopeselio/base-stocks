"use client";

import { useEffect, useMemo, useState } from "react";
import { erc20Abi, parseUnits, type Address } from "viem";
import {
  useConnection,
  useReadContracts,
  useSimulateContract,
  useWaitForTransactionReceipt,
  useWriteContract,
} from "wagmi";
import { USDC, basketZapAbi, withSlippage } from "@base-stocks/sdk";
import { num, usd } from "@/lib/format";

const SLIPPAGE_BPS = 100; // 1%
const DEADLINE_SECONDS = 20 * 60;

/**
 * Buy or sell a basket with USDC in one transaction through BasketZap, which routes each component
 * through its Aerodrome USDC pool and mints or redeems in-kind. Needs one approval the first time.
 */
/** Caller for quotes before a wallet connects. quoteMint/quoteRedeem never move the caller's funds. */
const QUOTE_ACCOUNT = "0x000000000000000000000000000000000000dEaD" as const;

export function ZapPanel({
  zap,
  basket,
  symbol,
  pools,
  navPerUnit,
}: {
  zap: Address;
  basket: Address;
  symbol: string;
  pools: Address[];
  navPerUnit: number;
}) {
  const [mode, setMode] = useState<"buy" | "sell">("buy");
  const [input, setInput] = useState("0.1");
  const { address } = useConnection();

  const units = useMemo(() => {
    try {
      return parseUnits(input || "0", 18);
    } catch {
      return 0n;
    }
  }, [input]);

  // Quotes run the real swaps in an eth_call and revert with the result: no wallet needed. wagmi only runs a
  // simulation that has an account, so a visitor who hasn't signed in quotes from a placeholder address.
  const quote = useSimulateContract({
    account: address ?? QUOTE_ACCOUNT,
    address: zap,
    abi: basketZapAbi,
    functionName: mode === "buy" ? "quoteMint" : "quoteRedeem",
    args: [basket, units, pools],
    query: { enabled: units > 0n, refetchInterval: 15_000 },
  });
  const quoted = quote.data?.result[0];
  const limit = quoted === undefined ? undefined : withSlippage(quoted, SLIPPAGE_BPS, mode === "buy" ? "max" : "min");

  const reads = useReadContracts({
    allowFailure: false,
    query: { enabled: !!address, refetchInterval: 8_000 },
    contracts: address
      ? ([
          {
            address: USDC,
            abi: erc20Abi,
            functionName: "balanceOf",
            args: [address],
          },
          {
            address: USDC,
            abi: erc20Abi,
            functionName: "allowance",
            args: [address, zap],
          },
          {
            address: basket,
            abi: erc20Abi,
            functionName: "balanceOf",
            args: [address],
          },
          {
            address: basket,
            abi: erc20Abi,
            functionName: "allowance",
            args: [address, zap],
          },
        ] as const)
      : [],
  });
  const [usdcBal = 0n, usdcAllowance = 0n, basketBal = 0n, basketAllowance = 0n] = (reads.data ?? []) as bigint[];

  const { writeContract, data: hash, isPending, error, reset } = useWriteContract();
  const receipt = useWaitForTransactionReceipt({ hash });
  const busy = isPending || receipt.isLoading;
  const { refetch } = reads;
  useEffect(() => {
    if (receipt.isSuccess) void refetch();
  }, [receipt.isSuccess, refetch]);

  const needsApproval = limit !== undefined && (mode === "buy" ? usdcAllowance < limit : basketAllowance < units);
  const short = mode === "buy" ? limit !== undefined && usdcBal < limit : basketBal < units;

  function act() {
    if (!address || units === 0n || limit === undefined) return;
    reset();
    if (needsApproval) {
      writeContract(
        mode === "buy"
          ? {
              address: USDC,
              abi: erc20Abi,
              functionName: "approve",
              args: [zap, limit],
            }
          : {
              address: basket,
              abi: erc20Abi,
              functionName: "approve",
              args: [zap, units],
            },
      );
      return;
    }
    const deadline = BigInt(Math.floor(Date.now() / 1000) + DEADLINE_SECONDS);
    writeContract(
      mode === "buy"
        ? {
            address: zap,
            abi: basketZapAbi,
            functionName: "mintWithUsdc",
            args: [basket, units, limit, address, pools, deadline],
          }
        : {
            address: zap,
            abi: basketZapAbi,
            functionName: "redeemToUsdc",
            args: [basket, units, limit, address, pools, deadline],
          },
    );
  }

  const quotedUsd = quoted === undefined ? undefined : Number(quoted) / 1e6;
  const perUnit = quotedUsd !== undefined && units > 0n ? quotedUsd / (Number(units) / 1e18) : undefined;
  const vsNavBps =
    perUnit !== undefined && navPerUnit > 0 ? Math.round(((perUnit - navPerUnit) / navPerUnit) * 1e4) : undefined;

  let label = mode === "buy" ? `Buy ${symbol} with USDC` : `Sell ${symbol} for USDC`;
  let disabled = busy || units === 0n || !address || limit === undefined;
  if (!address) {
    label = "Connect a wallet to trade";
  } else if (quote.isError) {
    label = "No quote: pools too thin?";
    disabled = true;
  } else if (short) {
    label = mode === "buy" ? "Not enough USDC" : `Not enough ${symbol}`;
    disabled = true;
  } else if (needsApproval) {
    label = mode === "buy" ? "Approve USDC" : `Approve ${symbol}`;
  }
  if (busy) label = receipt.isLoading ? "Confirming…" : "Check your wallet…";

  return (
    <aside className="h-fit space-y-4 rounded-xl border border-line bg-surface p-5">
      <div className="grid grid-cols-2 rounded-lg border border-line p-1 text-sm">
        {(["buy", "sell"] as const).map((m) => (
          <button
            key={m}
            onClick={() => {
              setMode(m);
              reset();
            }}
            className={`rounded-md py-1.5 capitalize ${mode === m ? "bg-accent text-white" : "text-muted"}`}
          >
            {m}
          </button>
        ))}
      </div>

      <label className="block text-sm">
        <span className="text-muted">Basket units</span>
        <input
          inputMode="decimal"
          value={input}
          onChange={(e) => setInput(e.target.value.replace(/[^0-9.]/g, ""))}
          className="num mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-lg outline-none focus:border-accent"
        />
        {address && (
          <span className="mt-1 block text-xs text-muted">
            You hold {num(Number(basketBal) / 1e18, 6)} {symbol} · {usd(Number(usdcBal) / 1e6)} USDC
          </span>
        )}
      </label>

      <dl className="space-y-1.5 text-sm">
        <div className="flex justify-between">
          <dt className="text-muted">{mode === "buy" ? "You pay" : "You receive"}</dt>
          <dd className="num">{quotedUsd === undefined ? (quote.isLoading ? "…" : "–") : usd(quotedUsd)}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted">{mode === "buy" ? "Max with 1% slippage" : "Min with 1% slippage"}</dt>
          <dd className="num">{limit === undefined ? "–" : usd(Number(limit) / 1e6)}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted">Price per unit vs NAV</dt>
          <dd className="num">
            {perUnit === undefined
              ? "–"
              : `${usd(perUnit)} (${vsNavBps! >= 0 ? "+" : ""}${(vsNavBps! / 100).toFixed(2)}%)`}
          </dd>
        </div>
      </dl>

      <button
        onClick={act}
        disabled={disabled}
        className="w-full rounded-lg bg-accent hover:bg-accent-hover py-2.5 font-medium text-white disabled:opacity-50"
      >
        {label}
      </button>

      {receipt.isSuccess && <p className="text-sm text-good">Confirmed.</p>}
      {error && <p className="break-words text-sm text-warn">{error.message.split("\n")[0]}</p>}
      <p className="text-xs text-muted">
        One transaction buys every component on Aerodrome and mints {symbol}, or redeems it and sells every component.
        Unused USDC is refunded.
      </p>
    </aside>
  );
}
