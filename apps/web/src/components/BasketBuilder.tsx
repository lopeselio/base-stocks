"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { parseEventLogs, type Address } from "viem";
import { useConnection, usePublicClient, useWaitForTransactionReceipt, useWriteContract } from "wagmi";
import { gasWithHeadroom } from "@/lib/gas";
import { BASE_STOCKS_DEPLOYMENTS, basketFactoryAbi } from "@base-stocks/sdk";
import { num, pct, usd } from "@/lib/format";
import { StockLogo } from "@/components/StockLogo";
import { Pip } from "@/components/Pip";
import { BuilderPerformance, Sparkline, type Holdings } from "@/components/BuilderPerformance";
import type { StockHistoryJson } from "@/lib/api";
import { draftQuery, type DraftParams } from "@/lib/draft";
import { statsOf, valueSeries } from "@/lib/perf";
import { DATA_SUFFIX } from "@/lib/builderCode";

interface Draft {
  ok: true;
  name: string;
  symbol: string;
  summary: string;
  picks: { symbol: string; token: Address; weight: number; reason: string }[];
}

const EXAMPLES = ["Chips and the clouds that rent them", "Companies with bitcoin on the balance sheet", "Mag7 without Tesla, tilted to NVIDIA"];

export interface BuilderStock {
  symbol: string;
  name?: string;
  token: Address;
  feed: Address;
  price: number;
  hasPool: boolean;
  icon?: string;
  stale?: boolean;
  premiumBps?: number;
  return7d?: number;
  return30d?: number;
}

/** An existing basket, for overlap and comparison. */
export interface BuilderBasket {
  symbol: string;
  address: Address;
  tokens: string[];
  /** Tokens per unit, matching `tokens`. */
  amounts?: number[];
  return7d?: number;
  return30d?: number;
}

/** NAV staleness bound stored in the basket (covers a long weekend). */
const MAX_PRICE_AGE = 4n * 24n * 60n * 60n;

const tick = (s: string) => s.replace(/c$/, "");
const SHADES = ["#0000ff", "#3c8aff", "#1d4ed8", "#7fb0ff", "#2b2bd9", "#a9c8ff", "#4f6bff", "#0b3fbf"];

type Tone = "good" | "warn" | "info";
interface Insight {
  tone: Tone;
  title: string;
  body: string;
}

/**
 * Compose an index from tokenized stocks and deploy it through BasketFactory. Weights are by value at
 * today's NAV; the basket then holds fixed token amounts, so weights drift with prices (like a
 * price-weighted index) and dividends compound through each stock's multiplier.
 */
export function BasketBuilder({
  stocks,
  baskets = [],
  history,
  initial,
}: {
  stocks: BuilderStock[];
  baskets?: BuilderBasket[];
  history?: StockHistoryJson;
  /** A draft opened from a shared link. */
  initial?: DraftParams;
}) {
  const [weights, setWeights] = useState<Record<string, number>>(() =>
    Object.fromEntries(
      (initial?.picks ?? []).flatMap((p) => {
        const s = stocks.find((x) => tick(x.symbol).toUpperCase() === p.ticker);
        return s ? [[s.token, p.weight]] : [];
      }),
    ),
  );
  const [unitValue, setUnitValue] = useState(String(initial?.value ?? 100));
  const [name, setName] = useState(initial?.name ?? "");
  const [symbol, setSymbol] = useState(initial?.symbol ?? "");
  const [copied, setCopied] = useState(false);
  const [query, setQuery] = useState("");
  const [onlyPooled, setOnlyPooled] = useState(false);
  const [sort, setSort] = useState<"30d" | "7d" | "az">("30d");
  const { address } = useConnection();
  const [idea, setIdea] = useState("");
  const [drafting, setDrafting] = useState(false);
  const [draft, setDraft] = useState<Draft | undefined>();
  const [draftError, setDraftError] = useState<string | undefined>();

  const { writeContract, data: hash, isPending, error, reset } = useWriteContract();
  const client = usePublicClient();
  const receipt = useWaitForTransactionReceipt({ hash });
  const created = useMemo(() => {
    if (!receipt.data) return undefined;
    const [ev] = parseEventLogs({ abi: basketFactoryAbi, logs: receipt.data.logs, eventName: "BasketCreated" });
    return ev?.args.basket as Address | undefined;
  }, [receipt.data]);

  async function describe(e: React.FormEvent) {
    e.preventDefault();
    if (!idea.trim() || drafting) return;
    setDrafting(true);
    setDraftError(undefined);
    try {
      const res = await fetch("/api/draft", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ prompt: idea }),
      });
      const d = (await res.json()) as Draft | { ok: false; message: string };
      if (!d.ok) {
        setDraftError(d.message);
        return;
      }
      setDraft(d);
      setWeights(Object.fromEntries(d.picks.map((p) => [p.token, p.weight])));
      setName(d.name);
      setSymbol(d.symbol);
      reset();
    } catch {
      setDraftError("The draft didn't come through. Try again, or pick stocks by hand.");
    } finally {
      setDrafting(false);
    }
  }

  const chosen = stocks.filter((s) => (weights[s.token] ?? 0) > 0);
  const totalWeight = chosen.reduce((a, s) => a + weights[s.token]!, 0);
  const value = Number(unitValue) || 0;

  const rows = chosen.map((s) => {
    const share = weights[s.token]! / totalWeight;
    const unitAmount = BigInt(Math.round(((value * share) / s.price) * 1e8));
    return { ...s, share, unitAmount };
  });

  const insights = useMemo(() => buildInsights(rows, baskets), [rows, baskets]);
  const holdingsKey = rows.map((r) => `${r.token}:${r.unitAmount}`).join(",");
  const holdings: Holdings = useMemo(
    () => new Map(rows.map((r) => [r.token.toLowerCase(), Number(r.unitAmount) / 1e8])),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- rows is rebuilt every render; the key captures it
    [holdingsKey],
  );
  const benchmark: Holdings | undefined = useMemo(() => {
    const m = baskets.find((b) => b.symbol === "bMAG7");
    return m?.amounts ? new Map(m.tokens.map((t, i) => [t.toLowerCase(), m.amounts![i]!])) : undefined;
  }, [baskets]);
  // Keep the address bar in step with the draft, so the link always reopens what's on screen.
  const link = rows.length
    ? draftQuery({
        picks: rows.map((r) => ({ symbol: r.symbol, weight: weights[r.token]! })),
        name: name.trim() || undefined,
        symbol: symbol.trim() || undefined,
        value: Number(unitValue) || undefined,
      })
    : "";
  useEffect(() => {
    const t = setTimeout(() => window.history.replaceState(null, "", link ? `/build?${link}` : "/build"), 300);
    return () => clearTimeout(t);
  }, [link]);
  const myStats = useMemo(() => {
    const s = history ? valueSeries(history, holdings) : undefined;
    return s ? statsOf(s) : undefined;
  }, [history, holdings]);

  async function copyLink() {
    await navigator.clipboard.writeText(`${window.location.origin}/build?${link}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  const shareText = `${name.trim() || "My basket"}: ${rows.map((r) => tick(r.symbol)).join(", ")}${
    myStats ? `. ${pct(myStats.ret)} over 30 days` : ""
  }. Built with Punnet on Base.`;

  const sparks = useMemo(
    () => new Map((history?.stocks ?? []).map((s) => [s.token.toLowerCase(), s.prices])),
    [history],
  );

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = stocks.filter(
      (s) =>
        (!onlyPooled || s.hasPool) &&
        (!q || s.symbol.toLowerCase().includes(q) || (s.name ?? "").toLowerCase().includes(q)),
    );
    const key = (s: BuilderStock) => (sort === "7d" ? (s.return7d ?? -9) : (s.return30d ?? -9));
    return sort === "az" ? list.sort((a, b) => a.symbol.localeCompare(b.symbol)) : list.sort((a, b) => key(b) - key(a));
  }, [stocks, query, onlyPooled, sort]);

  const sym = symbol.trim();
  const problems = [
    rows.length < 2 && "Pick at least two stocks.",
    rows.some((r) => r.unitAmount === 0n) && "Unit value is too small for one of the weights.",
    !name.trim() && "Name the basket.",
    !/^[A-Za-z0-9]{2,11}$/.test(sym) && "Symbol: 2–11 letters or digits.",
  ].filter(Boolean) as string[];

  function setWeight(token: string, w: number) {
    setWeights((x) => ({ ...x, [token]: w }));
    reset();
  }
  const toggle = (token: string) => setWeight(token, (weights[token] ?? 0) > 0 ? 0 : 1);
  const equalize = () => setWeights(Object.fromEntries(chosen.map((s) => [s.token, 1])));
  const clear = () => {
    setWeights({});
    setDraft(undefined);
    reset();
  };
  function suggest() {
    const t = rows.map((r) => tick(r.symbol));
    setName(t.length <= 3 ? t.join(" + ") : `${t.slice(0, 2).join(" + ")} and ${t.length - 2} more`);
    setSymbol(("b" + t.map((x) => x[0]).join("")).slice(0, 9).toUpperCase().replace(/^B/, "b"));
  }

  async function create() {
    reset();
    const request = {
      address: BASE_STOCKS_DEPLOYMENTS.basketFactory,
      abi: basketFactoryAbi,
      functionName: "createBasket" as const,
      args: [
        name.trim(),
        sym,
        rows.map((r) => r.token),
        rows.map((r) => r.unitAmount),
        rows.map((r) => r.feed),
        MAX_PRICE_AGE,
      ] as const,
    };
    const gas = address ? await gasWithHeadroom(client, address, request) : undefined;
    writeContract({ ...request, gas, dataSuffix: DATA_SUFFIX });
  }

  const busy = isPending || receipt.isLoading;
  let label = "Create basket";
  if (!address) label = "Connect a wallet to create";
  else if (busy) label = receipt.isLoading ? "Confirming…" : "Check your wallet…";
  const navNow = rows.reduce((a, r) => a + (Number(r.unitAmount) / 1e8) * r.price, 0);

  return (
    <div className="space-y-6">
      <form onSubmit={describe} className="rounded-xl border border-line bg-surface p-5">
        <div className="flex items-start gap-4">
          <span className={drafting ? "pip-hop relative inline-block" : "inline-block"}>
            <Pip mood={drafting ? "thinking" : "awake"} size={52} live />
            {drafting && <span className="pip-shadow" aria-hidden />}
          </span>
          <div>
            <label htmlFor="idea" className="font-medium">
              Describe your basket
            </label>
            <p className="mt-1 text-sm text-muted">
              Say what you want to own in plain words. Claude drafts the stocks and weights from the stocks below that
              can be bought with USDC, and fills in the builder. You can change anything before you create it.
            </p>
          </div>
        </div>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            id="idea"
            value={idea}
            maxLength={300}
            onChange={(e) => setIdea(e.target.value)}
            placeholder="Chips and the clouds that rent them, tilted to NVIDIA"
            className="flex-1 rounded-lg border border-line bg-bg px-3 py-2 outline-none focus:border-accent"
          />
          <button
            type="submit"
            disabled={drafting || idea.trim().length < 3}
            className="rounded-lg bg-accent px-4 py-2 font-medium text-white hover:bg-accent-hover disabled:opacity-50"
          >
            {drafting ? "Drafting…" : "Draft basket"}
          </button>
        </div>
        {!draft && !drafting && (
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            {EXAMPLES.map((x) => (
              <button
                key={x}
                type="button"
                onClick={() => setIdea(x)}
                className="rounded-full border border-line px-3 py-1 text-muted hover:border-accent hover:text-ink"
              >
                {x}
              </button>
            ))}
          </div>
        )}
        {draftError && <p className="mt-3 text-sm text-warn">{draftError}</p>}
        {draft && (
          <div className="mt-4 border-t border-line pt-4 text-sm">
            <p>
              <span className="font-medium">
                {draft.name} ({draft.symbol})
              </span>{" "}
              <span className="text-muted">{draft.summary}</span>
            </p>
            <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
              {draft.picks.map((p) => (
                <li key={p.token}>
                  <span className="num font-medium">
                    {tick(p.symbol)} ×{p.weight}
                  </span>{" "}
                  <span className="text-muted">{p.reason}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted">AI draft, not advice. Check the weights before you create it.</p>
          </div>
        )}
      </form>

      <div className="grid gap-8 lg:grid-cols-[1fr_400px]">
        {/* Picker */}
        <section aria-labelledby="pick" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="pick" className="text-lg font-semibold tracking-tight">
                Pick stocks
              </h2>
              <p className="text-sm text-muted">
                Stocks with a Chainlink price feed. Changes are each stock&apos;s value over the period.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search"
                aria-label="Search stocks"
                className="w-36 rounded-lg border border-line bg-surface px-3 py-1.5 outline-none focus:border-accent"
              />
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as typeof sort)}
                aria-label="Sort stocks"
                className="rounded-lg border border-line bg-surface px-2 py-1.5"
              >
                <option value="30d">Best 30 days</option>
                <option value="7d">Best 7 days</option>
                <option value="az">A to Z</option>
              </select>
              <label className="flex cursor-pointer items-center gap-1.5 text-muted">
                <input type="checkbox" checked={onlyPooled} onChange={(e) => setOnlyPooled(e.target.checked)} />
                Buyable with USDC
              </label>
            </div>
          </div>

          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((s) => {
              const on = (weights[s.token] ?? 0) > 0;
              const share = rows.find((r) => r.token === s.token)?.share;
              return (
                <li key={s.token}>
                  <button
                    type="button"
                    onClick={() => toggle(s.token)}
                    aria-pressed={on}
                    className={`relative w-full rounded-xl border p-4 text-left transition-colors ${
                      on ? "border-accent bg-tint ring-1 ring-accent" : "border-line bg-surface hover:border-accent"
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <StockLogo src={s.icon} symbol={s.symbol} size={32} />
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">{tick(s.symbol)}</span>
                        <span className="block truncate text-xs text-muted">{s.name ?? s.symbol}</span>
                      </span>
                      <span
                        aria-hidden
                        className={`grid h-6 w-6 place-items-center rounded-full text-sm font-semibold ${
                          on ? "bg-accent text-white" : "border border-line text-muted"
                        }`}
                      >
                        {on ? "✓" : "+"}
                      </span>
                    </span>
                    <span className="num mt-3 block text-lg font-semibold">{usd(s.price)}</span>
                    <span className="num mt-1 flex gap-3 text-xs">
                      <Change label="7d" v={s.return7d} />
                      <Change label="30d" v={s.return30d} />
                    </span>
                    {sparks.get(s.token.toLowerCase()) && <Sparkline prices={sparks.get(s.token.toLowerCase())!} />}
                    <span className="mt-2 flex items-center justify-between text-xs text-muted">
                      <span>{s.hasPool ? (s.stale ? "Feed paused, pool live" : "Feed and pool live") : "No USDC pool"}</span>
                      {share !== undefined && <span className="num font-medium text-accent-ink">{(share * 100).toFixed(0)}%</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {shown.length === 0 && <p className="text-sm text-muted">No stocks match.</p>}
        </section>

        {/* Basket, insights, create */}
        <aside className="h-fit space-y-4 lg:sticky lg:top-24">
          <div className="rounded-xl border border-line bg-surface p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Your basket</h2>
              {rows.length > 0 && (
                <span className="flex gap-3 text-xs">
                  <button type="button" onClick={equalize} className="text-accent-ink hover:underline">
                    Equal weights
                  </button>
                  <button type="button" onClick={clear} className="text-muted hover:text-ink">
                    Clear
                  </button>
                </span>
              )}
            </div>

            {rows.length === 0 ? (
              <p className="mt-3 text-sm text-muted">
                Tap stocks to add them, or describe a basket above. Insights appear here as you build.
              </p>
            ) : (
              <>
                <div className="mt-4 flex h-3 overflow-hidden rounded-full" role="img" aria-label="Allocation by value">
                  {rows.map((r, i) => (
                    <span
                      key={r.token}
                      title={`${tick(r.symbol)} ${(r.share * 100).toFixed(1)}%`}
                      style={{ width: `${r.share * 100}%`, background: SHADES[i % SHADES.length] }}
                      className="transition-[width] duration-300"
                    />
                  ))}
                </div>
                <ul className="mt-4 space-y-3">
                  {rows.map((r, i) => (
                    <li key={r.token} className="text-sm">
                      <div className="flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ background: SHADES[i % SHADES.length] }} />
                        <StockLogo src={r.icon} symbol={r.symbol} size={20} />
                        <span className="font-medium">{tick(r.symbol)}</span>
                        <span className="num ml-auto font-medium">{(r.share * 100).toFixed(1)}%</span>
                        <button
                          type="button"
                          onClick={() => toggle(r.token)}
                          aria-label={`Remove ${tick(r.symbol)}`}
                          className="ml-1 text-muted hover:text-bad"
                        >
                          ×
                        </button>
                      </div>
                      <div className="mt-1.5 flex items-center gap-3">
                        <input
                          type="range"
                          min={1}
                          max={10}
                          step={1}
                          value={Math.min(10, weights[r.token]!)}
                          onChange={(e) => setWeight(r.token, Number(e.target.value))}
                          aria-label={`${tick(r.symbol)} weight`}
                          className="flex-1"
                        />
                        <span className="num w-24 text-right text-xs text-muted">
                          {num(Number(r.unitAmount) / 1e8, 6)} / unit
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>

          {history && (
            <BuilderPerformance
              hist={history}
              holdings={holdings}
              benchmark={benchmark}
              labels={new Map(rows.map((r) => [r.token.toLowerCase(), { symbol: r.symbol, icon: r.icon }]))}
            />
          )}

          {insights.length > 0 && (
            <div className="rounded-xl border border-line bg-surface p-5" aria-live="polite">
              <h2 className="font-semibold">Insights</h2>
              <ul className="mt-3 space-y-3">
                {insights.map((x) => (
                  <li key={x.title} className="flex gap-3 text-sm">
                    <span
                      aria-hidden
                      className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                        x.tone === "good" ? "bg-good" : x.tone === "warn" ? "bg-warn" : "bg-accent"
                      }`}
                    />
                    <span>
                      <span className="font-medium">{x.title}</span>{" "}
                      <span className="text-muted">{x.body}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-muted">From live Chainlink and Aerodrome data. Past changes don&apos;t predict future ones.</p>
            </div>
          )}

          <div className="space-y-4 rounded-xl border border-line bg-surface p-5 text-sm">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Details</h2>
              {rows.length >= 2 && (
                <button type="button" onClick={suggest} className="text-xs text-accent-ink hover:underline">
                  Suggest a name
                </button>
              )}
            </div>
            <div className="grid grid-cols-[1fr_120px] gap-3">
              <label className="block">
                <span className="text-muted">Name</span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="AI Infrastructure"
                  className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 outline-none focus:border-accent"
                />
              </label>
              <label className="block">
                <span className="text-muted">Symbol</span>
                <input
                  value={symbol}
                  onChange={(e) => setSymbol(e.target.value.replace(/[^A-Za-z0-9]/g, ""))}
                  placeholder="bAI"
                  className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 outline-none focus:border-accent"
                />
              </label>
            </div>
            <label className="block">
              <span className="text-muted">Value of one unit today (USD)</span>
              <input
                inputMode="decimal"
                value={unitValue}
                onChange={(e) => setUnitValue(e.target.value.replace(/[^0-9.]/g, ""))}
                className="num mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 outline-none focus:border-accent"
              />
            </label>
            <div className="flex justify-between">
              <span className="text-muted">Value per unit</span>
              <span className="num">{usd(navNow)}</span>
            </div>

            {rows.length > 0 && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={copyLink}
                  className="flex-1 rounded-lg border border-line py-2 font-medium hover:border-accent"
                >
                  {copied ? "Link copied" : "Copy link"}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    window.open(
                      `https://x.com/intent/post?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(
                        `${window.location.origin}/build?${link}`,
                      )}`,
                      "_blank",
                      "noopener",
                    )
                  }
                  className="flex-1 rounded-lg border border-line py-2 font-medium hover:border-accent"
                >
                  Post on X
                </button>
              </div>
            )}

            <button
              onClick={create}
              disabled={!address || busy || problems.length > 0}
              className="w-full rounded-lg bg-accent py-2.5 font-medium text-white hover:bg-accent-hover disabled:opacity-50"
            >
              {label}
            </button>
            {problems[0] && rows.length > 0 && <p className="text-muted">{problems[0]}</p>}
            {created && (
              <p className="text-good">
                Created.{" "}
                <Link href={`/basket/${created}`} className="underline">
                  Open {sym}
                </Link>
              </p>
            )}
            {error && <p className="break-words text-warn">{error.message.split("\n")[0]}</p>}
            <p className="text-xs text-muted">
              Baskets are immutable and ownerless. Anyone can mint and redeem them in kind, and any basket whose stocks
              all have USDC pools can be bought with USDC. Creating one costs gas only.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}

function Change({ label, v }: { label: string; v?: number }) {
  if (v === undefined) return <span className="text-muted">{label} –</span>;
  return (
    <span className={v >= 0 ? "text-good" : "text-bad"}>
      {label} {pct(v)}
    </span>
  );
}

type Row = BuilderStock & { share: number; unitAmount: bigint };

/** Plain-language observations about the basket being built, all from live data. */
function buildInsights(rows: Row[], baskets: BuilderBasket[]): Insight[] {
  if (rows.length === 0) return [];
  const out: Insight[] = [];

  // Fixed token amounts: value then = sum of each holding at its old price.
  const past = (key: "return7d" | "return30d") => {
    if (rows.some((r) => r[key] === undefined)) return undefined;
    const then = rows.reduce((a, r) => a + r.share / (1 + r[key]!), 0);
    return { ret: 1 / then - 1, then };
  };
  const r30 = past("return30d");
  const r7 = past("return7d");
  if (r7) {
    const mag7 = baskets.find((b) => b.symbol === "bMAG7");
    out.push({
      tone: r7.ret >= 0 ? "good" : "warn",
      title: "Past week:",
      body: `${pct(r7.ret)}${mag7?.return7d !== undefined ? `, against ${pct(mag7.return7d)} for bMAG7` : ""}. The chart above shows 30 days.`,
    });
  }
  if (r30 || r7) {
    if (r30 && rows.length > 1) {
      const contrib = rows.map((r) => ({ r, c: (r.share - r.share / (1 + r.return30d!)) / r30.then }));
      const best = contrib.reduce((a, b) => (b.c > a.c ? b : a));
      const worst = contrib.reduce((a, b) => (b.c < a.c ? b : a));
      out.push({
        tone: "info",
        title: "What moved it:",
        body:
          best.c > 0
            ? `${tick(best.r.symbol)} added ${pct(best.c)}${worst.c < 0 ? ` and ${tick(worst.r.symbol)} took ${pct(worst.c)}` : ""} over 30 days.`
            : `every holding fell over 30 days. ${tick(worst.r.symbol)} took the most (${pct(worst.c)}); ${tick(best.r.symbol)} held up best.`,
      });
    }
  }

  if (rows.length === 1) {
    out.push({ tone: "info", title: "Add one more.", body: "A basket needs at least two stocks." });
  } else {
    const top = rows.reduce((a, b) => (b.share > a.share ? b : a));
    const effective = 1 / rows.reduce((a, r) => a + r.share * r.share, 0);
    out.push(
      top.share > 0.4
        ? {
            tone: "warn",
            title: "Concentrated.",
            body: `${tick(top.symbol)} is ${(top.share * 100).toFixed(0)}% of the value, so it will drive most of the moves.`,
          }
        : {
            tone: "good",
            title: "Spread out.",
            body: `Behaves like about ${effective.toFixed(1)} equal holdings; the largest, ${tick(top.symbol)}, is ${(top.share * 100).toFixed(0)}%.`,
          },
    );
  }

  const tokens = new Set(rows.map((r) => r.token.toLowerCase()));
  let overlap: { b: BuilderBasket; n: number } | undefined;
  for (const b of baskets) {
    const n = b.tokens.filter((t) => tokens.has(t.toLowerCase())).length;
    if (n >= 2 && (!overlap || n > overlap.n)) overlap = { b, n };
  }
  if (overlap) {
    const same = overlap.n === tokens.size && overlap.n === overlap.b.tokens.length;
    out.push({
      tone: "info",
      title: same ? `Same stocks as ${overlap.b.symbol}.` : `Overlaps ${overlap.b.symbol}.`,
      body: same
        ? "Only the weights differ. You could also buy the existing basket."
        : `${overlap.n} of your ${tokens.size} stocks are in ${overlap.b.symbol}.`,
    });
  }

  if (rows.every((r) => r.hasPool)) {
    const prem = rows.every((r) => r.premiumBps !== undefined)
      ? rows.reduce((a, r) => a + r.share * r.premiumBps!, 0) / 100
      : undefined;
    out.push({
      tone: "good",
      title: "Buyable with USDC.",
      body:
        prem === undefined
          ? "Every stock has an Aerodrome pool."
          : `Pools are trading ${prem >= 0 ? "+" : ""}${prem.toFixed(2)}% against feed value right now, before fees.`,
    });
  } else {
    const missing = rows.filter((r) => !r.hasPool).map((r) => tick(r.symbol));
    out.push({
      tone: "warn",
      title: "Not buyable with USDC.",
      body: `${missing.join(", ")} ${missing.length > 1 ? "have" : "has"} no Aerodrome pool, so this basket can only be minted in kind.`,
    });
  }

  const stale = rows.filter((r) => r.stale).map((r) => tick(r.symbol));
  if (stale.length)
    out.push({
      tone: "info",
      title: "Markets are closed.",
      body: `${stale.join(", ")} ${stale.length > 1 ? "feeds hold" : "feed holds"} the last close, so weights use that price. Pools keep trading.`,
    });

  return out;
}
