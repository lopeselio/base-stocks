"use client";

import { useState } from "react";
import { usd } from "@/lib/format";

const LLTV = 0.625;

/**
 * What a bMAG7 deposit could borrow on the Morpho market right now, where it would be liquidated, and how close
 * today's weekend gap is to pausing the market. Arithmetic only: no transaction.
 */
export function BorrowSimulator({
  value,
  bandBps,
  largestGapBps,
  largestGapSymbol,
}: {
  /** USD per bMAG7 that the oracle gives right now (or the last feed value when it is paused). */
  value: number;
  bandBps: number;
  largestGapBps?: number;
  largestGapSymbol?: string;
}) {
  const [units, setUnits] = useState("1");
  const [use, setUse] = useState(50);
  const n = Number(units) || 0;
  const collateral = n * value;
  const max = collateral * LLTV;
  const borrow = (max * use) / 100;
  const liqPrice = n > 0 ? borrow / (n * LLTV) : 0;
  const cushion = value > 0 ? 1 - liqPrice / value : 0;
  const gap = largestGapBps === undefined ? undefined : Math.abs(largestGapBps);
  const room = gap === undefined ? undefined : Math.max(0, bandBps - gap) / 100;

  return (
    <div className="mt-6 rounded-2xl border border-line p-4 sm:p-5">
      <h3 className="font-medium">Borrow simulator</h3>
      <p className="mt-1 text-sm text-muted">Try a deposit to see what it could borrow on the Morpho market.</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="text-muted">bMAG7 you deposit</span>
          <input
            inputMode="decimal"
            value={units}
            onChange={(e) => setUnits(e.target.value.replace(/[^0-9.]/g, ""))}
            className="num mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 outline-none focus:border-accent"
          />
          <span className="mt-1 block text-xs text-muted">Worth {usd(collateral)} at the oracle price</span>
        </label>
        <label className="block text-sm">
          <span className="text-muted">
            Borrow {use}% of the limit: <span className="num font-medium text-ink">{usd(borrow)}</span>
          </span>
          <input
            type="range"
            min={5}
            max={95}
            step={5}
            value={use}
            onChange={(e) => setUse(Number(e.target.value))}
            className="mt-3 w-full"
            aria-label="Share of the borrow limit"
          />
          <span className="mt-1 block text-xs text-muted">Limit {usd(max)} (62.5% of the deposit)</span>
        </label>
      </div>
      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
        <div className="rounded-lg bg-tint px-3 py-2">
          <dt className="text-xs text-muted">Liquidated below</dt>
          <dd className="num font-semibold">{usd(liqPrice)} per bMAG7</dd>
        </div>
        <div className="rounded-lg bg-tint px-3 py-2">
          <dt className="text-xs text-muted">Room before liquidation</dt>
          <dd className={`num font-semibold ${cushion < 0.15 ? "text-bad" : cushion < 0.3 ? "text-warn" : "text-good"}`}>
            a {(cushion * 100).toFixed(0)}% fall
          </dd>
        </div>
        <div className="rounded-lg bg-tint px-3 py-2">
          <dt className="text-xs text-muted">Pause trigger</dt>
          <dd className="num font-semibold">
            {room === undefined ? `${bandBps / 100}% gap` : `${room.toFixed(1)}% more gap`}
          </dd>
        </div>
      </dl>
      <p className="mt-3 text-xs text-muted">
        {gap !== undefined && largestGapSymbol
          ? `The widest gap right now is ${largestGapSymbol} at ${(gap / 100).toFixed(2)}%. If any stock's pool price moves ${bandBps / 100}% from its last feed price while feeds are frozen, the oracle stops pricing and borrowing, withdrawals and liquidations pause. `
          : ""}
        The market is new: borrowing needs someone to supply USDC first. Not advice.
      </p>
    </div>
  );
}
