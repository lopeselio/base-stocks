import { pct } from "@/lib/format";

/** A return, coloured by sign. Renders a dash when there is no history yet. */
export function Change({ value, className = "" }: { value?: number; className?: string }) {
  if (value === undefined) return <span className={`text-muted ${className}`}>–</span>;
  return <span className={`num ${value >= 0 ? "text-good" : "text-bad"} ${className}`}>{pct(value)}</span>;
}
