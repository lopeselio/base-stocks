import { ImageResponse } from "next/og";
import { isAddress, type Address } from "viem";
import { api } from "@/lib/api";
import { OG_SIZE, OgMark } from "@/components/OgParts";
import { stockIcons } from "@/lib/icons";

export const alt = "A Punnet stock basket on Base";
export const size = OG_SIZE;
export const contentType = "image/png";
export const revalidate = 600;

const pct = (f?: number) => (f === undefined ? "–" : `${f >= 0 ? "+" : ""}${(f * 100).toFixed(2)}%`);
const tone = (f?: number) => (f === undefined ? "#5b616e" : f >= 0 ? "#0b7f4f" : "#cf202f");

export default async function Image({ params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  const b = isAddress(address) ? await api.basket(address as Address).catch(() => null) : null;
  const icons = await stockIcons();
  const holdings = b ? b.components.map((c) => ({ s: c.symbol.replace(/c$/, ""), icon: icons.get(c.token.toLowerCase()) })) : [];
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          width: "100%",
          height: "100%",
          background: "#fff",
          padding: 72,
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <OgMark size={44} />
          <span style={{ fontSize: 34, fontWeight: 700 }}>Punnet</span>
          <span style={{ marginLeft: "auto", fontSize: 24, color: "#5b616e" }}>Stock basket on Base</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 64 }}>
          <span style={{ fontSize: 88, fontWeight: 700, letterSpacing: -3 }}>{b ? b.symbol : "Basket"}</span>
          <span style={{ fontSize: 34, color: "#5b616e", marginTop: 4 }}>{b ? b.name : ""}</span>
        </div>
        <div style={{ display: "flex", gap: 64, marginTop: 48 }}>
          <Stat label="Value per unit" value={b ? `$${b.navPerUnit.toFixed(2)}` : "–"} />
          <Stat label="7 days" value={pct(b?.return7d)} color={tone(b?.return7d)} />
          <Stat label="30 days" value={pct(b?.return30d)} color={tone(b?.return30d)} />
        </div>
        <div style={{ display: "flex", gap: 12, marginTop: "auto", flexWrap: "wrap" }}>
          {holdings.map((h) => (
            <span
              key={h.s}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                fontSize: 24,
                padding: "6px 18px 6px 6px",
                borderRadius: 999,
                background: "#eef0f3",
                fontWeight: 600,
              }}
            >
              {h.icon ? (
                <img src={h.icon} width={34} height={34} alt="" style={{ borderRadius: 999, background: "#fff" }} />
              ) : (
                <span style={{ width: 34, height: 34 }} />
              )}
              {h.s}
            </span>
          ))}
        </div>
      </div>
    ),
    size,
  );
}

function Stat({ label, value, color = "#0a0b0d" }: { label: string; value: string; color?: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      <span style={{ fontSize: 24, color: "#5b616e" }}>{label}</span>
      <span style={{ fontSize: 52, fontWeight: 700, color }}>{value}</span>
    </div>
  );
}
