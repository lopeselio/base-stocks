import { ImageResponse } from "next/og";
import { BASE_STOCKS_DEPLOYMENTS } from "@base-stocks/sdk";
import { api } from "@/lib/api";
import { draftHoldings, parseDraft } from "@/lib/draft";
import { statsOf, valueSeries } from "@/lib/perf";
import { stockIcons } from "@/lib/icons";
import { OG_SIZE, OgMark } from "@/components/OgParts";

/** Share image for a draft basket link: holdings, and how it would have done over 30 days against bMAG7. */
export async function GET(req: Request) {
  const d = parseDraft(Object.fromEntries(new URL(req.url).searchParams));
  const [board, hist, mag7, icons] = await Promise.all([
    api.board().catch(() => []),
    api.stockHistory().catch(() => null),
    api.basket(BASE_STOCKS_DEPLOYMENTS.bMAG7).catch(() => null),
    stockIcons(),
  ]);
  const { found, holdings } = draftHoldings(d?.picks ?? [], board, d?.value);
  const mine = hist && holdings.size ? valueSeries(hist, holdings) : undefined;
  const bench =
    hist && mag7
      ? valueSeries(hist, new Map(mag7.components.map((c) => [c.token.toLowerCase(), Number(c.unitAmount) / 1e8])))
      : undefined;
  const s = mine ? statsOf(mine) : undefined;
  const sb = bench && mine ? statsOf({ t: bench.t.filter((t) => t >= mine.t[0]!), v: bench.v.filter((_, i) => bench.t[i]! >= mine.t[0]!) }) : undefined;
  const pct = (f?: number) => (f === undefined ? "–" : `${f >= 0 ? "+" : ""}${(f * 100).toFixed(1)}%`);
  const total = found.reduce((a, x) => a + x.p.weight, 0) || 1;

  // A small line of the draft's value, drawn as SVG.
  let line = "";
  if (mine) {
    const vs = mine.v;
    const min = Math.min(...vs);
    const span = Math.max(...vs) - min || 1;
    line = vs.map((v, i) => `${i ? "L" : "M"}${((i / (vs.length - 1)) * 1056).toFixed(1)} ${(150 - ((v - min) / span) * 140).toFixed(1)}`).join(" ");
  }
  const up = (s?.ret ?? 0) >= 0;

  return new ImageResponse(
    (
      <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", background: "#fff", padding: 64, fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <OgMark size={40} />
          <span style={{ fontSize: 30, fontWeight: 700 }}>Punnet</span>
          <span style={{ marginLeft: "auto", fontSize: 22, color: "#5b616e" }}>Draft basket on Base</span>
        </div>
        <div style={{ display: "flex", alignItems: "baseline", gap: 20, marginTop: 36 }}>
          <span style={{ fontSize: 64, fontWeight: 700, letterSpacing: -2 }}>{d?.name || "My basket"}</span>
          {d?.symbol && <span style={{ fontSize: 34, color: "#5b616e" }}>{d.symbol}</span>}
        </div>
        <div style={{ display: "flex", gap: 10, marginTop: 20, flexWrap: "wrap" }}>
          {found.map((x) => (
            <span
              key={x.p.ticker}
              style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 22, padding: "5px 16px 5px 5px", borderRadius: 999, background: "#eef0f3", fontWeight: 600 }}
            >
              {icons.get(x.s.token.toLowerCase()) ? (
                // eslint-disable-next-line @next/next/no-img-element -- next/og renders plain img
                <img src={icons.get(x.s.token.toLowerCase())} width={30} height={30} alt="" style={{ borderRadius: 999, background: "#fff" }} />
              ) : (
                <span style={{ width: 30, height: 30 }} />
              )}
              {x.p.ticker} {Math.round((x.p.weight / total) * 100)}%
            </span>
          ))}
        </div>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 48, marginTop: 36 }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: 22, color: "#5b616e" }}>Last 30 days</span>
            <span style={{ fontSize: 64, fontWeight: 700, color: up ? "#0b7f4f" : "#cf202f" }}>{pct(s?.ret)}</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: 22, color: "#5b616e" }}>bMAG7</span>
            <span style={{ fontSize: 40, fontWeight: 600, color: "#5b616e" }}>{pct(sb?.ret)}</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: 22, color: "#5b616e" }}>Deepest fall</span>
            <span style={{ fontSize: 40, fontWeight: 600 }}>{pct(s?.drawdown)}</span>
          </div>
        </div>
        {line && (
          <svg width="1072" height="156" viewBox="0 0 1072 156" style={{ marginTop: "auto" }}>
            <path d={line} fill="none" stroke="#0000ff" strokeWidth="4" />
          </svg>
        )}
      </div>
    ),
    { ...OG_SIZE, headers: { "cache-control": "public, max-age=600, s-maxage=600" } },
  );
}
