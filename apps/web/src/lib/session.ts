/**
 * The US stock market's regular session (NYSE, 9:30 to 16:00 New York time, weekdays), which decides whether a
 * tokenized stock's Chainlink NAV is live or frozen at the last close. Early closes are ignored.
 */

/** NYSE full-day holidays, New York dates. */
const HOLIDAYS = new Set([
  "2026-01-01", "2026-01-19", "2026-02-16", "2026-04-03", "2026-05-25", "2026-06-19", "2026-07-03", "2026-09-07",
  "2026-11-26", "2026-12-25",
  "2027-01-01", "2027-01-18", "2027-02-15", "2027-03-26", "2027-05-31", "2027-06-18", "2027-07-05", "2027-09-06",
  "2027-11-25", "2027-12-24",
]);

const OPEN_MIN = 9 * 60 + 30;
const CLOSE_MIN = 16 * 60;

/** New York wall-clock parts for an instant. */
function ny(ms: number) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
    hourCycle: "h23",
  }).formatToParts(new Date(ms));
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    weekday: get("weekday"),
    minutes: Number(get("hour")) * 60 + Number(get("minute")),
  };
}

const tradingDay = (p: ReturnType<typeof ny>) =>
  p.weekday !== "Sat" && p.weekday !== "Sun" && !HOLIDAYS.has(p.date);

export interface Session {
  open: boolean;
  /** Why it is closed, for the label. */
  reason?: "weekend" | "holiday" | "overnight";
  /** The next open (if closed) or close (if open), as epoch ms. */
  next: number;
}

/**
 * Market state at `now`, and when it next changes. Opens and closes fall on half hours in New York, which are half
 * hours in UTC too, so it steps half an hour at a time.
 */
export function session(now = Date.now()): Session {
  const p = ny(now);
  const open = tradingDay(p) && p.minutes >= OPEN_MIN && p.minutes < CLOSE_MIN;
  const HALF = 30 * 60_000;
  let t = now - (now % HALF) + HALF;
  for (let i = 0; i < 2 * 24 * 8; i++, t += HALF) {
    const q = ny(t);
    const isOpen = tradingDay(q) && q.minutes >= OPEN_MIN && q.minutes < CLOSE_MIN;
    if (isOpen !== open) break;
  }
  const reason = open
    ? undefined
    : p.weekday === "Sat" || p.weekday === "Sun"
      ? "weekend"
      : HOLIDAYS.has(p.date)
        ? "holiday"
        : "overnight";
  return { open, reason, next: t };
}

/** "3h 02m", "1d 4h", "12m". */
export function until(ms: number, now = Date.now()) {
  const m = Math.max(0, Math.round((ms - now) / 60_000));
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ${String(m % 60).padStart(2, "0")}m`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
}
