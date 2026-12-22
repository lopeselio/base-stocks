export const usd = (n: number, digits = 2) =>
  n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

/**
 * "$1.2M", "$315.4K", "$196". Written out by hand: Intl's compact notation differs between Node and browsers
 * ("$196" vs "$196.0"), which breaks hydration in client components.
 */
export function compactUsd(n: number) {
  const a = Math.abs(n);
  const [d, unit] = a >= 1e9 ? [1e9, "B"] : a >= 1e6 ? [1e6, "M"] : a >= 1e3 ? [1e3, "K"] : [1, ""];
  const v = (a / (d as number)).toFixed(1).replace(/\.0$/, "");
  return `${n < 0 ? "-" : ""}$${v}${unit}`;
}

export const num = (n: number, digits = 4) => n.toLocaleString("en-US", { maximumFractionDigits: digits });

export const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

export function ago(ms: number, now = Date.now()) {
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 90) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 90) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 36) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

export const basescan = (a: string) => `https://basescan.org/address/${a}`;

/** Signed percent from a fraction: 0.0512 → "+5.12%". */
export const pct = (f: number, digits = 2) => `${f >= 0 ? "+" : ""}${(f * 100).toFixed(digits)}%`;
