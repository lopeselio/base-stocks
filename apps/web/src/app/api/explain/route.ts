import { anthropic, type AnthropicLanguageModelOptions } from "@ai-sdk/anthropic";
import { generateText } from "ai";
import { isAddress, type Address } from "viem";
import { api } from "@/lib/api";

/**
 * "Explain this basket": a short plain-language summary of what a basket holds and how it has moved, written by
 * Claude Haiku 5.5 from on-chain data only. Runs when someone clicks, and each basket's answer is cached for 6 hours,
 * so cost stays flat however many people visit.
 */

const MODEL = "claude-haiku-5-5";
const TTL = 6 * 3600_000;
const cache = new Map<string, { at: number; text: string }>();
const hits = new Map<string, number[]>();
let day = { start: Date.now(), count: 0 };

function limited(ip: string) {
  const now = Date.now();
  if (now - day.start > 86_400_000) day = { start: now, count: 0 };
  const mine = (hits.get(ip) ?? []).filter((t) => now - t < 10 * 60_000);
  if (mine.length >= 10 || day.count >= 400) return true;
  mine.push(now);
  hits.set(ip, mine);
  day.count++;
  if (hits.size > 5000) hits.clear();
  return false;
}

const fail = (message: string, status: number) => Response.json({ ok: false, message }, { status });

export async function POST(req: Request) {
  let address: unknown;
  try {
    ({ address } = await req.json());
  } catch {
    return fail("Send JSON with an address.", 400);
  }
  if (typeof address !== "string" || !isAddress(address)) return fail("Not a basket address.", 400);
  const key = address.toLowerCase();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return Response.json({ ok: true, text: hit.text, cached: true });
  if (!process.env.ANTHROPIC_API_KEY) return fail("Explanations aren't switched on here.", 503);
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (limited(ip)) return fail("Too many requests for now. Try again in a few minutes.", 429);

  const [basket, board, listings] = await Promise.all([
    api.basket(address as Address).catch(() => null),
    api.board().catch(() => []),
    api.stocks().catch(() => []),
  ]);
  if (!basket) return fail("Not a basket.", 404);
  const names = new Map(listings.map((l) => [l.contractAddress.toLowerCase(), l.name]));
  const rows = basket.components.map((c) => {
    const r = board.find((b) => b.token.toLowerCase() === c.token.toLowerCase());
    const value = (Number(c.unitAmount) / 1e8) * (r?.price ?? 0); // feeds price one token, like nav()
    return { c, r, value };
  });
  const total = rows.reduce((a, x) => a + x.value, 0) || 1;
  const facts = rows
    .map(
      ({ c, r, value }) =>
        `- ${names.get(c.token.toLowerCase()) ?? c.symbol} (${c.symbol}): ${((value / total) * 100).toFixed(1)}% of value` +
        (r?.return7d !== undefined ? `, 7d ${(r.return7d * 100).toFixed(1)}%` : "") +
        (r?.return30d !== undefined ? `, 30d ${(r.return30d * 100).toFixed(1)}%` : ""),
    )
    .join("\n");
  const pctOf = (x?: number) => (x === undefined ? "n/a" : `${(x * 100).toFixed(1)}%`);

  try {
    const { text } = await generateText({
      model: anthropic(MODEL),
      // No thinking: short factual output, and thinking tokens would eat the output budget.
      providerOptions: { anthropic: { thinking: { type: "disabled" }, effort: "low" } satisfies AnthropicLanguageModelOptions },
      maxOutputTokens: 400,
      abortSignal: AbortSignal.timeout(25_000),
      system:
        "You explain stock baskets on Punnet, an app on Base where one token holds tokenized stocks one to one. " +
        "Write 3 or 4 short sentences of plain prose, no lists, no headings, no markdown. Say what the basket holds and " +
        "what ties the companies together, which holdings dominate by value, and how it moved recently using only the " +
        "numbers given. Use only the facts given and general knowledge of what each company does. Never predict prices, " +
        "never recommend buying or selling, and don't call anything safe or risky.",
      prompt:
        `Basket: ${basket.name} (${basket.symbol}). Value per unit $${basket.navPerUnit.toFixed(2)}. ` +
        `Change over 7 days ${pctOf(basket.return7d)}, over 30 days ${pctOf(basket.return30d)}.\nHoldings:\n${facts}`,
    });
    const clean = text.replace(/[*#_`]/g, "").trim();
    cache.set(key, { at: Date.now(), text: clean });
    return Response.json({ ok: true, text: clean });
  } catch (e) {
    console.error("explain failed:", e instanceof Error ? e.message : e);
    return fail("The explanation didn't come through. Try again shortly.", 502);
  }
}
