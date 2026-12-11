/**
 * Hero graphic: one trading week of a tokenized stock. The Aerodrome pool trades every hour; the Chainlink
 * NAV feed runs 24/5 and holds its last value from Friday evening to Sunday evening.
 * Data is a fixed, seeded illustration, not live prices.
 */
const W = 1200;
const H = 340;
const TOP = 40;
const BOTTOM = 290;
const HOURS = 168;
const FREEZE_START = 4 * 24 + 20; // Friday 20:00 ET
const FREEZE_END = 6 * 24 + 20; // Sunday 20:00 ET

function series() {
  let seed = 7;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647 - 0.5;
  };
  const pool: number[] = [];
  let p = 100;
  for (let h = 0; h <= HOURS; h++) {
    const weekend = h >= FREEZE_START && h < FREEZE_END;
    p += rand() * (weekend ? 1.1 : 0.9) + (weekend ? 0.075 : 0.004);
    pool.push(p);
  }
  const feed = pool.map((v, h) => (h >= FREEZE_START && h < FREEZE_END ? pool[FREEZE_START] : v));
  return { pool, feed };
}

const x = (h: number) => (h / HOURS) * W;

export function WeekChart() {
  const { pool, feed } = series();
  const all = [...pool, ...feed];
  const lo = Math.min(...all) - 1;
  const hi = Math.max(...all) + 1;
  const y = (v: number) => BOTTOM - ((v - lo) / (hi - lo)) * (BOTTOM - TOP);
  const line = (s: number[]) => s.map((v, h) => `${h ? "L" : "M"}${x(h).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  const gap =
    pool
      .slice(FREEZE_START, FREEZE_END + 1)
      .map((v, i) => `${i ? "L" : "M"}${x(FREEZE_START + i).toFixed(1)} ${y(v).toFixed(1)}`)
      .join(" ") +
    ` L${x(FREEZE_END).toFixed(1)} ${y(feed[FREEZE_START]).toFixed(1)} L${x(FREEZE_START).toFixed(1)} ${y(feed[FREEZE_START]).toFixed(1)} Z`;
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const frozenY = y(feed[FREEZE_START]);
  const endY = y(pool[HOURS]);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="lp-week h-auto w-full" role="img" aria-labelledby="week-title">
      <title id="week-title">
        Over one week the pool price keeps moving every hour, while the Chainlink feed holds Friday&apos;s value until
        Sunday evening.
      </title>
      <rect
        className="lp-weekend"
        x={x(FREEZE_START)}
        y={TOP - 24}
        width={x(FREEZE_END) - x(FREEZE_START)}
        height={BOTTOM - TOP + 24}
        rx="10"
        fill="#fff"
        fillOpacity="0.09"
      />
      {days.map((d, i) => (
        <g key={d}>
          {i > 0 && <line x1={x(i * 24)} x2={x(i * 24)} y1={TOP - 24} y2={BOTTOM} stroke="#fff" strokeOpacity="0.12" />}
          <text x={x(i * 24 + 12)} y={H - 16} textAnchor="middle" fill="#fff" fillOpacity="0.7" fontSize="15">
            {d}
          </text>
        </g>
      ))}
      <path className="lp-gap" d={gap} fill="#fff" fillOpacity="0.22" />
      <path
        className="lp-draw lp-feed"
        d={line(feed)}
        pathLength={1}
        fill="none"
        stroke="#9fc2ff"
        strokeWidth="4"
        strokeLinejoin="round"
      />
      <path
        className="lp-draw lp-pool"
        d={line(pool)}
        pathLength={1}
        fill="none"
        stroke="#fff"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <g className="lp-note lp-note-1">
        <circle cx={x(FREEZE_START)} cy={frozenY} r="6" fill="#9fc2ff" />
        <text x={x(FREEZE_START) - 14} y={frozenY + 34} textAnchor="end" fill="#fff" fontSize="16">
          Chainlink feed stops on Friday evening
        </text>
      </g>
      <g className="lp-note lp-note-2">
        <circle cx={W - 4} cy={endY} r="6" fill="#fff" />
        <text x={x(FREEZE_START) + 18} y={TOP - 2} fill="#fff" fontSize="16" fontWeight="600">
          The tokens keep trading all weekend
        </text>
      </g>
    </svg>
  );
}
