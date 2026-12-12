"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { parseEventLogs, type Address } from "viem";
import { useConnection, useWaitForTransactionReceipt, useWriteContract } from "wagmi";
import { BASE_STOCKS_DEPLOYMENTS, basketFactoryAbi } from "@base-stocks/sdk";
import { num, usd } from "@/lib/format";
import { StockLogo } from "@/components/StockLogo";
import { Pip } from "@/components/Pip";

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
  token: Address;
  feed: Address;
  price: number;
  hasPool: boolean;
  icon?: string;
}

/** NAV staleness bound stored in the basket (covers a long weekend). */
const MAX_PRICE_AGE = 4n * 24n * 60n * 60n;

/**
 * Compose an index from tokenized stocks and deploy it through BasketFactory. Weights are by value at
 * today's NAV; the basket then holds fixed token amounts, so weights drift with prices (like a
 * price-weighted index) and dividends compound through each stock's multiplier.
 */
export function BasketBuilder({ stocks }: { stocks: BuilderStock[] }) {
  const [weights, setWeights] = useState<Record<string, number>>({});
  const [unitValue, setUnitValue] = useState("100");
  const [name, setName] = useState("");
  const [symbol, setSymbol] = useState("");
  const { address } = useConnection();
  const [idea, setIdea] = useState("");
  const [drafting, setDrafting] = useState(false);
  const [draft, setDraft] = useState<Draft | undefined>();
  const [draftError, setDraftError] = useState<string | undefined>();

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

  const { writeContract, data: hash, isPending, error, reset } = useWriteContract();
  const receipt = useWaitForTransactionReceipt({ hash });
  const created = useMemo(() => {
    if (!receipt.data) return undefined;
    const [ev] = parseEventLogs({ abi: basketFactoryAbi, logs: receipt.data.logs, eventName: "BasketCreated" });
    return ev?.args.basket as Address | undefined;
  }, [receipt.data]);

  const sym = symbol.trim();
  const problems = [
    rows.length < 2 && "Pick at least two stocks.",
    rows.some((r) => r.unitAmount === 0n) && "Unit value is too small for one of the weights.",
    !name.trim() && "Name the basket.",
    !/^[A-Za-z0-9]{2,11}$/.test(sym) && "Symbol: 2–11 letters or digits.",
  ].filter(Boolean) as string[];
  const allPooled = rows.every((r) => r.hasPool);

  function toggle(token: string) {
    setWeights((w) => ({ ...w, [token]: (w[token] ?? 0) > 0 ? 0 : 1 }));
    reset();
  }

  function create() {
    reset();
    writeContract({
      address: BASE_STOCKS_DEPLOYMENTS.basketFactory,
      abi: basketFactoryAbi,
      functionName: "createBasket",
      args: [
        name.trim(),
        sym,
        rows.map((r) => r.token),
        rows.map((r) => r.unitAmount),
        rows.map((r) => r.feed),
        MAX_PRICE_AGE,
      ],
    });
  }

  const busy = isPending || receipt.isLoading;
  let label = "Create basket";
  if (!address) label = "Connect a wallet to create";
  else if (busy) label = receipt.isLoading ? "Confirming…" : "Check your wallet…";

  return (
    <div className="space-y-6">
    <form onSubmit={describe} className="rounded-xl border border-line bg-surface p-5">
      <div className="flex items-start gap-4">
        <Pip mood={drafting ? "thinking" : "awake"} size={52} />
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
                  {p.symbol.replace(/c$/, "")} ×{p.weight}
                </span>{" "}
                <span className="text-muted">{p.reason}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">AI draft, not advice. Check the weights below before you create it.</p>
        </div>
      )}
    </form>
    <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="w-full min-w-[520px] text-sm">
          <thead className="text-left text-xs text-muted">
            <tr className="border-b border-line">
              <th className="px-5 py-3 font-medium">Stock</th>
              <th className="px-5 py-3 text-right font-medium">NAV</th>
              <th className="px-5 py-3 text-right font-medium">Weight</th>
              <th className="px-5 py-3 text-right font-medium">Tokens / unit</th>
            </tr>
          </thead>
          <tbody>
            {stocks.map((s) => {
              const row = rows.find((r) => r.token === s.token);
              const on = (weights[s.token] ?? 0) > 0;
              return (
                <tr key={s.token} className="border-b border-line last:border-0">
                  <td className="px-5 py-2.5">
                    <label className="flex cursor-pointer items-center gap-2">
                      <input type="checkbox" checked={on} onChange={() => toggle(s.token)} />
                      <StockLogo src={s.icon} symbol={s.symbol} size={22} />
                      <span className="font-medium">{s.symbol}</span>
                      {!s.hasPool && <span className="text-xs text-muted">no USDC pool</span>}
                    </label>
                  </td>
                  <td className="num px-5 py-2.5 text-right">{usd(s.price)}</td>
                  <td className="px-5 py-2.5 text-right">
                    {on ? (
                      <input
                        inputMode="decimal"
                        aria-label={`${s.symbol} weight`}
                        value={weights[s.token]}
                        onChange={(e) =>
                          setWeights((w) => ({ ...w, [s.token]: Math.max(0, Number(e.target.value) || 0) }))
                        }
                        className="num w-16 rounded border border-line bg-bg px-2 py-1 text-right"
                      />
                    ) : (
                      <span className="text-muted">–</span>
                    )}
                  </td>
                  <td className="num px-5 py-2.5 text-right">
                    {row ? `${num(Number(row.unitAmount) / 1e8, 8)} (${(row.share * 100).toFixed(1)}%)` : ""}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <aside className="h-fit space-y-4 rounded-xl border border-line bg-surface p-5 text-sm">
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
        <label className="block">
          <span className="text-muted">Value of one unit at today&apos;s NAV (USD)</span>
          <input
            inputMode="decimal"
            value={unitValue}
            onChange={(e) => setUnitValue(e.target.value.replace(/[^0-9.]/g, ""))}
            className="num mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 outline-none focus:border-accent"
          />
        </label>

        <div className="flex justify-between">
          <span className="text-muted">Components</span>
          <span className="num">{rows.length}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted">NAV per unit</span>
          <span className="num">{usd(rows.reduce((a, r) => a + (Number(r.unitAmount) / 1e8) * r.price, 0))}</span>
        </div>
        {rows.length > 0 && (
          <p className={allPooled ? "text-good" : "text-warn"}>
            {allPooled
              ? "Every component has an Aerodrome USDC pool: the basket is buyable with USDC right away."
              : "Some components have no USDC pool: minting will be in-kind only for this basket."}
          </p>
        )}

        <button
          onClick={create}
          disabled={!address || busy || problems.length > 0}
          className="w-full rounded-lg bg-accent hover:bg-accent-hover py-2.5 font-medium text-white disabled:opacity-50"
        >
          {label}
        </button>
        {address && problems[0] && <p className="text-muted">{problems[0]}</p>}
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
          Baskets are immutable and ownerless. Anyone can mint and redeem them in-kind, and any basket whose components
          have USDC pools can be bought with USDC through BasketZap. Creating a basket costs gas only.
        </p>
      </aside>
    </div>
    </div>
  );
}
