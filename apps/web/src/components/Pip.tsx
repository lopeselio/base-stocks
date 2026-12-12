/**
 * Pip, Punnet's mascot: the logo (a square split into holdings) with a face and feet.
 * Moods: awake (markets open), asleep (markets closed, the basket keeps working), thinking (drafting), lost (404).
 */
export type PipMood = "awake" | "asleep" | "thinking" | "lost";

export function Pip({
  mood = "awake",
  size = 64,
  className = "",
  title,
  live = false,
}: {
  mood?: PipMood;
  size?: number;
  className?: string;
  title?: string;
  /** Blink, and float the z's when asleep. */
  live?: boolean;
}) {
  const id = `pip-${mood}`;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      className={`shrink-0 overflow-visible ${mood === "thinking" ? "pip-bob" : ""} ${live ? "pip-live" : ""} ${className}`}
    >
      <defs>
        <mask id={id}>
          <rect width="64" height="64" fill="#fff" />
          <path d="M35 0v64M35 31H64" stroke="#000" strokeWidth="3" />
        </mask>
      </defs>
      {/* feet */}
      <rect x="15" y="53" width="10" height="7" rx="3.5" fill="#0a0b0d" />
      <rect x="39" y="53" width="10" height="7" rx="3.5" fill="#0a0b0d" />
      {/* body: the Punnet mark */}
      <rect x="6" y="4" width="52" height="52" rx="13" fill="var(--accent, #0000ff)" mask={`url(#${id})`} />
      {/* cheeks */}
      <circle cx="15" cy="37" r="3.2" fill="#3c8aff" opacity="0.9" />
      <circle cx="51" cy="41" r="3.2" fill="#3c8aff" opacity="0.9" />
      <Face mood={mood} />
    </svg>
  );
}

function Face({ mood }: { mood: PipMood }) {
  const eye = (cx: number, cy: number, dx = 0, dy = 0) => (
    <g key={cx} className="pip-eye">
      <circle cx={cx} cy={cy} r="5.2" fill="#fff" />
      <circle cx={cx + dx} cy={cy + dy} r="2.6" fill="#0a0b0d" />
    </g>
  );
  switch (mood) {
    case "asleep":
      return (
        <g fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round">
          <path d="M16 26q5 4 10 0" />
          <path d="M41 22q5 4 10 0" />
          <path d="M29 40q4 2.5 8 0" />
          <g stroke="none" fill="#0a0b0d" fontFamily="ui-sans-serif, system-ui" fontWeight="700" className="pip-z">
            <text x="52" y="11" fontSize="9">z</text>
            <text x="58" y="4" fontSize="6">z</text>
          </g>
        </g>
      );
    case "thinking":
      return (
        <g>
          {eye(21, 25, 1.6, -1.8)}
          {eye(46, 20, 1.6, -1.8)}
          <circle cx="33" cy="41" r="2.6" fill="#fff" />
        </g>
      );
    case "lost":
      return (
        <g>
          {eye(21, 25, -1.4, 0.6)}
          {eye(46, 20, 1.4, 0.6)}
          <path d="M40 11l10 -3" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M26 42q3.5 -3 7 0t7 0" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      );
    default:
      return (
        <g>
          {eye(21, 25, 0.8, 0.6)}
          {eye(46, 20, -0.8, 0.6)}
          <path d="M26 38q7 7 14 0" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
        </g>
      );
  }
}
