import type { StockHistoryJson } from "@/lib/api";

/** Shared performance maths for the builder, basket pages and share images (server and client). */

/** Holdings as token amounts per unit, keyed by lowercase token address. */
export type Holdings = Map<string, number>;

export interface Series {
  t: number[];
  v: number[];
}

/** Value of fixed holdings at each point of the shared grid, from the first point where every price is known. */
export function valueSeries(hist: StockHistoryJson, holdings: Holdings): Series | undefined {
  const cols = hist.stocks.filter((s) => holdings.has(s.token.toLowerCase()));
  if (cols.length === 0 || cols.length < holdings.size) return undefined;
  const n = cols[0]!.prices.length;
  const t: number[] = [];
  const v: number[] = [];
  for (let j = 0; j < n; j++) {
    let sum = 0;
    let ok = true;
    for (const c of cols) {
      const p = c.prices[j];
      if (p == null) {
        ok = false;
        break;
      }
      sum += holdings.get(c.token.toLowerCase())! * p;
    }
    if (!ok) continue;
    t.push(hist.from + j * hist.step);
    v.push(sum);
  }
  return v.length >= 8 ? { t, v } : undefined;
}

export interface Stats {
  ret: number;
  drawdown: number;
  vol?: number;
  best?: number;
  worst?: number;
}

/** Return, deepest fall from a peak, annualised volatility of trading days, and the best and worst day. */
export function statsOf(s: Series): Stats {
  const { v } = s;
  let peak = v[0]!;
  let drawdown = 0;
  for (const x of v) {
    peak = Math.max(peak, x);
    drawdown = Math.min(drawdown, x / peak - 1);
  }
  const days: number[] = [];
  for (let j = 4; j < v.length; j += 4) {
    const r = v[j]! / v[j - 4]! - 1;
    if (Math.abs(r) > 1e-9) days.push(r); // skip weekends and holidays, when feeds don't move
  }
  let vol: number | undefined;
  if (days.length >= 5) {
    const m = days.reduce((a, b) => a + b, 0) / days.length;
    const sd = Math.sqrt(days.reduce((a, b) => a + (b - m) ** 2, 0) / (days.length - 1));
    vol = sd * Math.sqrt(252);
  }
  return {
    ret: v[v.length - 1]! / v[0]! - 1,
    drawdown,
    vol,
    best: days.length ? Math.max(...days) : undefined,
    worst: days.length ? Math.min(...days) : undefined,
  };
}

