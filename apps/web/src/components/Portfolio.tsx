"use client";

import { PipLoader } from "@/components/PipLoader";
import Link from "next/link";
import { useMemo, useState } from "react";
import { erc20Abi, isAddress, type Address } from "viem";
import { useConnection, useReadContracts } from "wagmi";
import { num, pct, short, usd } from "@/lib/format";
import { StockLogo } from "@/components/StockLogo";
import { Pip } from "@/components/Pip";

interface PBasket {
  address: Address;
  symbol: string;
  name: string;
  nav: number;
  market?: number;
  r30?: number;
  components: { token: Address; sharesPerUnit: number; unitAmount: number }[];
}
interface PStock {
  token: Address;
  symbol: string;
  name: string;
  icon?: string;
  multiplier: number;
  price?: number;
  marketPrice?: number;
  r30?: number;
}

const tick = (s: string) => s.replace(/c$/, "");

/**
 * A wallet's baskets and stocks, read live from Base, plus look-through exposure: every company share owned
 * directly or through baskets, added up.
 */
export function Portfolio({
  initialAddress,
  baskets,
  stocks,
}: {
  initialAddress?: string;
  baskets: PBasket[];
  stocks: PStock[];
}) {
  const { address: connected } = useConnection();
  const [typed, setTyped] = useState(initialAddress ?? "");
  const who = (isAddress(typed) ? typed : connected) as Address | undefined;

  const contracts = useMemo(
    () =>
      who
        ? [...baskets.map((b) => b.address), ...stocks.map((s) => s.token)].map(
            (address) => ({ address, abi: erc20Abi, functionName: "balanceOf", args: [who] }) as const,
          )
        : [],
    [who, baskets, stocks],
  );
  const reads = useReadContracts({ contracts, allowFailure: true, query: { enabled: !!who, refetchInterval: 30_000 } });
  const bal = (i: number) => {
    const r = reads.data?.[i];
    return r && r.status === "success" ? (r.result as bigint) : 0n;
  };

  const view = useMemo(() => {
    if (!reads.data) return undefined;
    const byToken = new Map(stocks.map((s) => [s.token.toLowerCase(), s]));
    const held = baskets
      .map((b, i) => ({ b, units: Number(bal(i)) / 1e18 }))
      .filter((x) => x.units > 0)
      .map((x) => ({ ...x, value: x.units * x.b.nav, market: x.b.market === undefined ? undefined : x.units * x.b.market }));
    const direct = stocks
      .map((s, i) => ({ s, tokens: Number(bal(baskets.length + i)) / 1e8 }))
      .filter((x) => x.tokens > 0)
      .map((x) => ({ ...x, value: x.s.price === undefined ? undefined : x.tokens * x.s.price }));

    // Look-through: company shares from baskets and from tokens held directly.
    const exp = new Map<string, { s: PStock; shares: number; value: number; via: Set<string> }>();
    const add = (token: string, shares: number, value: number, via: string) => {
      const s = byToken.get(token.toLowerCase());
      if (!s) return;
      const e = exp.get(token.toLowerCase()) ?? { s, shares: 0, value: 0, via: new Set<string>() };
      e.shares += shares;
      e.value += value;
      e.via.add(via);
      exp.set(token.toLowerCase(), e);
    };
    for (const h of held)
      for (const c of h.b.components) {
        const s = byToken.get(c.token.toLowerCase());
        add(c.token, h.units * c.sharesPerUnit, h.units * c.unitAmount * (s?.price ?? 0), h.b.symbol);
      }
    for (const d of direct) add(d.s.token, d.tokens * d.s.multiplier, d.value ?? 0, "held directly");
    const exposure = [...exp.values()].sort((a, b) => b.value - a.value);
    const total = held.reduce((a, h) => a + h.value, 0) + direct.reduce((a, d) => a + (d.value ?? 0), 0);
    const market =
      held.reduce((a, h) => a + (h.market ?? h.value), 0) +
      direct.reduce((a, d) => a + (d.s.marketPrice !== undefined ? d.tokens * d.s.marketPrice : (d.value ?? 0)), 0);
    // Same holdings 30 days ago: each company's value then, at its own 30-day change.
    const then = exposure.reduce((a, e) => a + e.value / (1 + (e.s.r30 ?? 0)), 0);
    const r30 = total > 0 && then > 0 && exposure.some((e) => e.s.r30 !== undefined) ? total / then - 1 : undefined;
    const dividends = held.reduce(
      (a, h) => a + h.b.components.reduce((x, c) => x + h.units * (c.sharesPerUnit - c.unitAmount) * (byToken.get(c.token.toLowerCase())?.price ?? 0) / (byToken.get(c.token.toLowerCase())?.multiplier || 1), 0),
      0,
    );
    return { held, direct, exposure, total, market, r30, dividends };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- bal reads reads.data
  }, [reads.data, baskets, stocks]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-4 sm:flex-row sm:items-center">
        <input
          value={typed}
          onChange={(e) => setTyped(e.target.value.trim())}
          placeholder={connected ? `Your wallet ${short(connected)}, or paste another address` : "Paste a wallet address, or connect"}
          aria-label="Wallet address"
          className="num flex-1 rounded-lg border border-line bg-bg px-3 py-2 outline-none focus:border-accent"
        />
        {who && <span className="text-sm text-muted">Showing {short(who)}</span>}
      </div>

      {!who ? (
        <Empty text="Connect a wallet or paste an address to see its baskets and stocks." />
      ) : reads.isLoading || !view ? (
        <PipLoader label="Reading balances from Base…" />
      ) : view.held.length === 0 && view.direct.length === 0 ? (
        <Empty text="This wallet holds no baskets or tokenized stocks yet.">
          <Link href="/markets" className="mt-4 inline-block rounded-lg bg-accent px-4 py-2 font-medium text-white hover:bg-accent-hover">
            Browse baskets
          </Link>
        </Empty>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-4">
            <Figure label="Value at feed prices" value={usd(view.total)} />
            <Figure label="Value at 24/7 pool prices" value={usd(view.market)} sub={view.total ? `${pct(view.market / view.total - 1)} vs feeds` : undefined} />
            <Figure label="Last 30 days, these holdings" value={view.r30 === undefined ? "–" : pct(view.r30)} tone={view.r30} />
            <Figure label="Added by reinvested dividends" value={view.dividends > 0 && view.dividends < 0.01 ? "under $0.01" : usd(view.dividends)} sub="Extra shares since each stock token launched" />
          </div>

          <section className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-line bg-surface p-5">
              <h2 className="font-semibold">Holdings</h2>
              <ul className="mt-3 divide-y divide-line text-sm">
                {view.held.map((h) => (
                  <li key={h.b.address} className="flex items-center justify-between py-2.5">
                    <Link href={`/basket/${h.b.address}`} className="hover:text-accent-ink">
                      <span className="font-medium">{h.b.symbol}</span> <span className="text-muted">{h.b.name}</span>
                      <span className="block text-xs text-muted">{num(h.units, 6)} units</span>
                    </Link>
                    <span className="num text-right">
                      {usd(h.value)}
                      {h.b.r30 !== undefined && <span className={`block text-xs ${h.b.r30 >= 0 ? "text-good" : "text-bad"}`}>{pct(h.b.r30)} 30d</span>}
                    </span>
                  </li>
                ))}
                {view.direct.map((d) => (
                  <li key={d.s.token} className="flex items-center justify-between py-2.5">
                    <span className="flex items-center gap-2">
                      <StockLogo src={d.s.icon} symbol={d.s.symbol} size={22} />
                      <span>
                        <span className="font-medium">{tick(d.s.symbol)}</span> <span className="text-muted">{d.s.name}</span>
                        <span className="block text-xs text-muted">{num(d.tokens, 6)} tokens</span>
                      </span>
                    </span>
                    <span className="num">{d.value === undefined ? "–" : usd(d.value)}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-line bg-surface p-5">
              <h2 className="font-semibold">What you own underneath</h2>
              <p className="mt-1 text-xs text-muted">Company shares across every basket and direct holding, by value.</p>
              <ul className="mt-3 space-y-2.5 text-sm">
                {view.exposure.map((e) => (
                  <li key={e.s.token}>
                    <div className="flex items-center gap-2">
                      <StockLogo src={e.s.icon} symbol={e.s.symbol} size={20} />
                      <span className="font-medium">{tick(e.s.symbol)}</span>
                      <span className="text-xs text-muted">{num(e.shares, 6)} shares · {[...e.via].join(", ")}</span>
                      <span className="num ml-auto">{view.total ? `${((e.value / view.total) * 100).toFixed(1)}%` : ""}</span>
                    </div>
                    <div className="mt-1 h-1.5 rounded bg-tint">
                      <div className="h-1.5 rounded bg-accent" style={{ width: `${view.total ? (e.value / view.total) * 100 : 0}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
              {view.exposure[0] && view.total > 0 && view.exposure[0].value / view.total > 0.3 && (
                <p className="mt-3 text-xs text-warn">
                  {tick(view.exposure[0].s.symbol)} is {((view.exposure[0].value / view.total) * 100).toFixed(0)}% of everything here
                  {view.exposure[0].via.size > 1 ? `, held through ${[...view.exposure[0].via].join(" and ")}` : ""}.
                </p>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function Figure({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: number }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <p className="text-xs text-muted">{label}</p>
      <p className={`num mt-1 text-2xl font-semibold ${tone === undefined ? "" : tone >= 0 ? "text-good" : "text-bad"}`}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
    </div>
  );
}

function Empty({ text, children }: { text: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-line bg-surface py-12 text-center">
      <Pip mood="awake" size={72} />
      <p className="mt-4 max-w-sm text-muted">{text}</p>
      {children}
    </div>
  );
}
