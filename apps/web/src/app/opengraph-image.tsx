import { ImageResponse } from "next/og";
import { OG_SIZE, OgMark } from "@/components/OgParts";

export const alt = "Punnet: index funds you can mint on a Saturday. Stock baskets on Base.";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", background: "#fff", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
            <OgMark size={56} />
            <span style={{ fontSize: 44, fontWeight: 700, letterSpacing: -1 }}>Punnet</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: 76, fontWeight: 700, letterSpacing: -3, lineHeight: 1.02, maxWidth: 760 }}>
              Index funds you can mint on a Saturday.
            </span>
            <span style={{ marginTop: 24, fontSize: 28, color: "#5b616e", maxWidth: 720 }}>
              Baskets of tokenized stocks on Base. Buy with USDC, borrow on weekends, describe your own.
            </span>
          </div>
        </div>
        <div style={{ display: "flex", width: 300, background: "#0000ff", alignItems: "flex-end", padding: 40 }}>
          <span style={{ color: "#fff", fontSize: 24, fontWeight: 600 }}>Built on Base</span>
        </div>
      </div>
    ),
    size,
  );
}
