/** Looping explainer graphics for the landing page. CSS/SVG only; still frames make sense with motion off. */

const MAG7 = ["AAPL", "AMZN", "GOOGL", "META", "MSFT", "NVDA", "TSLA"];

/** USDC splits into seven stocks, which merge into one basket token. */
export function ZapFlow() {
  const sx = 70;
  const mx = 250;
  const ex = 430;
  const cy = 150;
  const ys = MAG7.map((_, i) => 36 + i * 38);
  return (
    <svg viewBox="0 0 500 300" className="h-auto w-full" role="img" aria-labelledby="zap-title">
      <title id="zap-title">USDC is swapped into seven stocks, which are minted into one bMAG7 token.</title>
      {ys.map((yy, i) => {
        const d = `M${sx} ${cy} C ${sx + 90} ${cy}, ${mx - 90} ${yy}, ${mx - 30} ${yy} L ${mx + 30} ${yy} C ${ex - 90} ${yy}, ${ex - 90} ${cy}, ${ex} ${cy}`;
        return (
          <g key={i}>
            <path d={d} fill="none" stroke="var(--line)" strokeWidth="1.5" />
            <circle r="5.5" fill="var(--accent)" className="lp-motion-only">
              <animateMotion
                dur="3.6s"
                begin={`${i * 0.06}s`}
                repeatCount="indefinite"
                path={d}
                keyPoints="0;1;1"
                keyTimes="0;0.72;1"
                calcMode="linear"
              />
              <animate
                attributeName="opacity"
                dur="3.6s"
                begin={`${i * 0.06}s`}
                repeatCount="indefinite"
                values="0;1;1;0;0"
                keyTimes="0;0.06;0.68;0.74;1"
              />
            </circle>
          </g>
        );
      })}
      {MAG7.map((t, i) => (
        <g key={t}>
          <rect x={mx - 30} y={ys[i] - 13} width="60" height="26" rx="13" fill="var(--surface)" stroke="var(--line)" />
          <text x={mx} y={ys[i] + 4.5} textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--ink)">
            {t}
          </text>
        </g>
      ))}
      <circle cx={sx} cy={cy} r="34" fill="#2775ca" />
      <text x={sx} y={cy + 5} textAnchor="middle" fontSize="14" fontWeight="700" fill="#fff">
        USDC
      </text>
      <g className="lp-pulse" style={{ transformOrigin: `${ex}px ${cy}px` }}>
        <circle cx={ex} cy={cy} r="38" fill="var(--accent)" />
        <text x={ex} y={cy + 5} textAnchor="middle" fontSize="14" fontWeight="700" fill="#fff">
          bMAG7
        </text>
      </g>
    </svg>
  );
}

/** A price drifts out of its 10% band; the oracle stops answering and borrowing pauses until it returns. */
export function GuardBand() {
  const mid = 140;
  const band = 48;
  // One 480-wide period, seamless at both ends; it leaves the band between x=120 and x=180.
  const pts: [number, number][] = [];
  for (let px = 0; px <= 480; px += 12) {
    const wobble = Math.sin(px / 23) * 14 + Math.sin(px / 9) * 6;
    const spike = px >= 96 && px <= 204 ? Math.sin(((px - 96) / 108) * Math.PI) * 78 : 0;
    pts.push([px, mid - wobble * (spike ? 0.3 : 1) - spike]);
  }
  pts[pts.length - 1][1] = pts[0][1];
  const one = pts.map(([a, b], i) => `${i ? "L" : "M"}${a} ${b.toFixed(1)}`).join(" ");
  const two = pts.map(([a, b]) => `L${a + 480} ${b.toFixed(1)}`).join(" ");
  const now = 360;
  return (
    <svg viewBox="0 0 480 300" className="h-auto w-full" role="img" aria-labelledby="guard-title">
      <title id="guard-title">
        While the price stays inside a 10% band around the last feed value, borrowing is open. When it leaves the band,
        borrowing pauses.
      </title>
      <rect
        className="lp-band"
        x="0"
        y={mid - band}
        width="480"
        height={band * 2}
        fill="var(--accent)"
        fillOpacity="0.1"
      />
      <line x1="0" x2="480" y1={mid} y2={mid} stroke="var(--accent-ink)" strokeDasharray="4 6" strokeOpacity="0.7" />
      <text x="12" y={mid + band + 20} fontSize="12" fill="var(--muted)">
        Friday&apos;s close ±10%
      </text>
      <clipPath id="guard-clip">
        <rect x="0" y="0" width={now} height="300" />
      </clipPath>
      <g clipPath="url(#guard-clip)">
        <path
          className="lp-scroll"
          d={`${one} ${two}`}
          fill="none"
          stroke="var(--ink)"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      </g>
      <line x1={now} x2={now} y1="20" y2="250" stroke="var(--line)" />
      <g transform={`translate(${now - 72} 262)`}>
        <g className="lp-state-open">
          <rect width="144" height="28" rx="14" fill="var(--good)" />
          <text x="72" y="18.5" textAnchor="middle" fontSize="13" fontWeight="600" fill="#fff">
            Borrowing open
          </text>
        </g>
        <g className="lp-state-paused">
          <rect width="144" height="28" rx="14" fill="var(--warn)" />
          <text x="72" y="18.5" textAnchor="middle" fontSize="13" fontWeight="600" fill="#fff">
            Borrowing paused
          </text>
        </g>
      </g>
    </svg>
  );
}

/** Basket weights rearranging, as when building a custom index. */
export function WeightBars() {
  const bars = [
    { t: "NVDA", a: 0.9, b: 0.35, c: 0.6 },
    { t: "MSFT", a: 0.55, b: 0.8, c: 0.45 },
    { t: "COIN", a: 0.3, b: 0.6, c: 0.95 },
    { t: "MSTR", a: 0.7, b: 0.25, c: 0.5 },
    { t: "ORCL", a: 0.4, b: 0.7, c: 0.3 },
  ];
  return (
    <div
      className="flex h-full flex-col justify-end gap-3 p-6 sm:p-10"
      role="img"
      aria-label="Bars for five stocks change height as the basket weights are adjusted."
    >
      <div className="flex h-48 items-end gap-4">
        {bars.map((b) => (
          <div key={b.t} className="flex h-full flex-1 items-end">
            <div
              className="lp-bar h-full w-full rounded-t-md bg-accent"
              style={{ "--a": b.a, "--b": b.b, "--c": b.c, transform: `scaleY(${b.a})` } as React.CSSProperties}
            />
          </div>
        ))}
      </div>
      <div className="flex gap-4 border-t border-line pt-3">
        {bars.map((b) => (
          <div key={b.t} className="flex-1 text-center text-xs font-semibold">
            {b.t}
          </div>
        ))}
      </div>
    </div>
  );
}

/** An agent conversation, revealed line by line. Figures come from the live API. */
export function AgentTerminal({ lines }: { lines: { who: "you" | "agent"; text: string }[] }) {
  return (
    <div className="h-full rounded-2xl bg-[#0a0b0d] p-6 font-mono text-[13px] leading-relaxed text-[#eef0f3] sm:p-8">
      <div className="mb-5 flex gap-1.5" aria-hidden>
        <span className="h-2.5 w-2.5 rounded-full bg-[#32353d]" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#32353d]" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#32353d]" />
      </div>
      <div className="space-y-3">
        {lines.map((l, i) => (
          <p
            key={i}
            className={`lp-line ${l.who === "you" ? "text-white" : "text-[#b1b7c3]"}`}
            style={{ "--i": i } as React.CSSProperties}
          >
            <span className={l.who === "you" ? "text-[#3c8aff]" : "text-[#5b616e]"}>
              {l.who === "you" ? "you  " : "agent"}
            </span>{" "}
            {l.text}
          </p>
        ))}
      </div>
    </div>
  );
}
