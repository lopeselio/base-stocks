import { Pip, type PipMood } from "@/components/Pip";

/** Pip hopping while something loads. `inline` sits in a row of text; otherwise it's centred in its own block. */
export function PipLoader({
  label = "Loading…",
  mood = "awake",
  size = 56,
  inline = false,
}: {
  label?: string;
  mood?: PipMood;
  size?: number;
  inline?: boolean;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={inline ? "inline-flex items-center gap-2 text-sm text-muted" : "flex flex-col items-center gap-3 py-12 text-sm text-muted"}
    >
      <span className="pip-hop relative inline-block" style={{ width: size, height: size }}>
        <Pip mood={mood} size={size} live />
        <span className="pip-shadow" aria-hidden />
      </span>
      <span>{label}</span>
    </div>
  );
}
