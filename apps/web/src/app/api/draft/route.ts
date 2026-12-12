import { anthropic, type AnthropicLanguageModelOptions } from "@ai-sdk/anthropic";
import { generateText, Output } from "ai";
import { z } from "zod";
import { api } from "@/lib/api";

/**
 * "Describe your basket": turn a plain-language idea into a draft basket (name, symbol, stocks, weights).
 * The model may only choose stocks that have a Chainlink feed and an Aerodrome USDC pool, so every draft can be
 * deployed and bought with USDC. It never deploys anything: the draft fills the builder, and the person edits
 * and signs. Runs on Claude Haiku 5.5 with ANTHROPIC_API_KEY.
 *
 * Spend: one draft is about 2k input and at most 900 output tokens on Haiku, well under a cent. The limits below
 * cap use per instance; the hard ceiling is the spend limit on the Anthropic account.
 */

const MODEL = "claude-haiku-5-5";
const MAX_PROMPT = 300;

// Per-instance limits: enough for real use, small enough that abuse costs little.
const PER_IP = 6; // drafts per IP per 10 minutes
const PER_HOUR = 120; // drafts per instance per hour
const PER_DAY = 1000; // drafts per instance per day
const hits = new Map<string, number[]>();
const recent: number[] = [];
let day = { start: Date.now(), count: 0 };
function limited(ip: string) {
  const now = Date.now();
  if (now - day.start > 86_400_000) day = { start: now, count: 0 };
  const mine = (hits.get(ip) ?? []).filter((t) => now - t < 10 * 60_000);
  while (recent.length && now - recent[0]! > 3_600_000) recent.shift();
  if (mine.length >= PER_IP || recent.length >= PER_HOUR || day.count >= PER_DAY) return true;
  day.count++;
  mine.push(now);
  hits.set(ip, mine);
  recent.push(now);
  if (hits.size > 5000) hits.clear();
  return false;
}

const clip = (t: string, n: number) => (t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t);
const fail = (message: string, status: number) => Response.json({ ok: false, message }, { status });

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  let prompt: unknown;
  try {
    ({ prompt } = await req.json());
  } catch {
    return fail("Send JSON with a prompt.", 400);
  }
  if (typeof prompt !== "string" || prompt.trim().length < 3) return fail("Describe the basket in a few words.", 400);
  if (prompt.length > MAX_PROMPT) return fail(`Keep it under ${MAX_PROMPT} characters.`, 400);
  if (!process.env.ANTHROPIC_API_KEY) return fail("Drafting isn't switched on here. Pick stocks by hand.", 503);
  if (limited(ip)) return fail("Too many drafts for now. Try again in a few minutes.", 429);

  const [board, listings] = await Promise.all([api.board().catch(() => []), api.stocks().catch(() => [])]);
  const names = new Map(listings.map((l) => [l.contractAddress.toLowerCase(), l.name]));
  const usable = board.filter((r) => r.pool && r.feed);
  if (usable.length < 2) return fail("Stock prices are unavailable right now. Try again shortly.", 503);
  const symbols = usable.map((r) => r.symbol) as [string, ...string[]];

  const schema = z.object({
    possible: z.boolean().describe("false if the idea can't be built from the listed stocks, or isn't a basket idea"),
    message: z.string().describe("When not possible: one short sentence saying why. Otherwise empty."),
    name: z.string().describe("Basket name, 2–4 words, title case"),
    symbol: z.string().max(16).describe("Ticker: a lowercase b, then 2–8 capitals or digits, e.g. bCHIPS"),
    picks: z
      .array(
        z.object({
          symbol: z.string().describe("Exactly as written in the list, e.g. NVDAc"),
          weight: z.number().describe("Relative weight by value, a whole number from 1 to 10"),
          reason: z.string().describe("Why this stock fits the idea, plain words, no advice"),
        }),
      )
      .describe("2 to 8 stocks"),
    summary: z.string().describe("One or two sentences describing the basket. Factual, no predictions."),
  });

  const menu = usable
    .map(
      (r) =>
        `${r.symbol} (${names.get(r.token.toLowerCase()) ?? r.symbol.replace(/c$/, "")}): $${r.price.toFixed(2)}` +
        (r.return7d !== undefined ? `, 7d ${(r.return7d * 100).toFixed(1)}%` : "") +
        (r.return30d !== undefined ? `, 30d ${(r.return30d * 100).toFixed(1)}%` : ""),
    )
    .join("\n");

  try {
    const ask = () =>
      generateText({
        model: anthropic(MODEL),
      // No thinking: short factual output, and thinking tokens would eat the output budget.
      providerOptions: { anthropic: { thinking: { type: "disabled" }, effort: "low" } satisfies AnthropicLanguageModelOptions },
        maxOutputTokens: 900,
        abortSignal: AbortSignal.timeout(30_000),
        output: Output.object({ schema }),
        system:
          "You draft stock baskets for Punnet, an app on Base where a basket is one token holding tokenized stocks. " +
          "Pick 2 to 8 stocks ONLY from the list given, with relative weights by value. Match the person's idea and any " +
          "tilt they ask for. If the idea needs stocks that aren't listed, use the closest listed ones and say so in the " +
          "summary; if nothing listed fits, or the request isn't a basket idea, set possible to false and explain in " +
          "message. Reasons describe what the company does and why it fits. Never predict prices or give investment " +
          "advice. Prices and returns are for context only.",
        prompt: `Stocks you can use (live NAV price and recent change):\n${menu}\n\nThe idea: ${prompt.trim()}`,
      });
    // One retry: now and then the structured output doesn't parse.
    const { output } = await ask().catch(() => ask());

    if (!output.possible) {
      const message = clip(output.message || "That idea can't be built from the listed stocks.", 220);
      return Response.json({ ok: false, message });
    }
    // Keep only listed stocks (a model can name one that isn't buyable), merge duplicates, clamp the numbers.
    const bySymbol = new Map<string, { symbol: string; weight: number; reason: string }>();
    for (const p of output.picks) {
      const sym = symbols.find((x) => x.toLowerCase() === p.symbol.trim().toLowerCase());
      if (!sym) continue;
      const weight = Math.min(10, Math.max(1, Math.round(p.weight) || 1));
      const prev = bySymbol.get(sym);
      bySymbol.set(
        sym,
        prev ? { ...prev, weight: Math.min(10, prev.weight + weight) } : { symbol: sym, weight, reason: clip(p.reason, 140) },
      );
      if (bySymbol.size === 8) break;
    }
    const picks = [...bySymbol.values()].map((p) => ({
      ...p,
      token: usable.find((r) => r.symbol === p.symbol)!.token,
    }));
    if (picks.length < 2) {
      return Response.json({ ok: false, message: "The draft needs at least two stocks. Try a broader idea." });
    }
    // The builder accepts 2–11 letters or digits.
    const tail = output.symbol.replace(/[^A-Za-z0-9]/g, "").replace(/^b/, "").toUpperCase().slice(0, 9);
    const symbol = "b" + (tail.length >= 2 ? tail : "BASKET");
    return Response.json({
      ok: true,
      name: clip(output.name.trim(), 40),
      symbol,
      summary: clip(output.summary, 280),
      picks,
    });
  } catch (e) {
    console.error("draft failed:", e instanceof Error ? e.message : e);
    return fail("The draft didn't come through. Try again, or pick stocks by hand.", 502);
  }
}
