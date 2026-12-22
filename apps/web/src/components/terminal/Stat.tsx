/** One cell of a terminal stat strip. */
export function Stat({
  label,
  value,
  note,
  tone,
}: {
  label: string;
  value: React.ReactNode;
  note?: React.ReactNode;
  tone?: "bad" | "good" | "accent";
}) {
  const color = tone === "bad" ? "text-bad" : tone === "good" ? "text-good" : tone === "accent" ? "text-accent-ink" : "";
  return (
    <div className="min-w-0 bg-surface px-5 py-4">
      <div className="text-xs text-muted">{label}</div>
      <div className={`num mt-1 truncate text-2xl font-semibold tracking-tight ${color}`}>{value}</div>
      {note && <div className="mt-0.5 truncate text-xs text-muted">{note}</div>}
    </div>
  );
}

export function StatStrip({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line lg:grid-cols-4">
      {children}
    </div>
  );
}
