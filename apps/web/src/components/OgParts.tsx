/** Pieces shared by the share-card images (rendered by next/og, so plain flexbox divs only). */
export function OgMark({ size, color = "#0000ff" }: { size: number; color?: string }) {
  const g = size * 0.07;
  const r = size * 0.2;
  const left = size * 0.53;
  return (
    <div style={{ display: "flex", width: size, height: size, gap: g }}>
      <div style={{ width: left - g / 2, height: size, background: color, borderRadius: `${r}px 0 0 ${r}px` }} />
      <div style={{ display: "flex", flexDirection: "column", gap: g, flex: 1 }}>
        <div style={{ height: size * 0.52 - g / 2, background: color, borderRadius: `0 ${r}px 0 0` }} />
        <div style={{ flex: 1, background: color, borderRadius: `0 0 ${r}px 0` }} />
      </div>
    </div>
  );
}

export const OG_SIZE = { width: 1200, height: 630 };
