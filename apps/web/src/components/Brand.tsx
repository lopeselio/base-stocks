/**
 * Punnet mark: one square split into holdings, like a portfolio treemap. One token, many stocks. The lines
 * are cut out of the square, so it reads on light and dark backgrounds.
 */
export function Logo({ size = 22, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden className={`shrink-0 ${className}`}>
      <defs>
        <mask id="bs-cut">
          <rect width="24" height="24" fill="#fff" />
          <path d="M12.6 0v24M12.6 12.4H24" stroke="#000" strokeWidth="1.7" />
        </mask>
      </defs>
      <rect x="2" y="2" width="20" height="20" rx="5" fill="var(--accent)" mask="url(#bs-cut)" />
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
