/** base-stocks mark: three rising bars, in Base Blue. Deliberately not Base's own square logo. */
export function Logo({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden className="shrink-0">
      <rect x="2" y="13" width="5.5" height="9" rx="1" fill="var(--accent)" />
      <rect x="9.25" y="8" width="5.5" height="14" rx="1" fill="var(--accent)" />
      <rect x="16.5" y="2" width="5.5" height="20" rx="1" fill="var(--accent)" />
    </svg>
  );
}

/** "Built on Base" badge: the Base square plus wordmark, linking to base.org. */
export function BuiltOnBase({ className = "" }: { className?: string }) {
  return (
    <a
      href="https://base.org"
      target="_blank"
      rel="noreferrer"
      className={`inline-flex items-center gap-2 rounded-full border border-line bg-tint px-3 py-1 text-xs font-medium text-ink hover:border-accent ${className}`}
    >
      <span className="inline-block h-3 w-3 rounded-[3px] bg-[#0000ff]" aria-hidden />
      Built on Base
    </a>
  );
}
