"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/terminal", label: "Gaps" },
  { href: "/terminal/radar", label: "Liquidation radar" },
];

export function TerminalTabs() {
  const path = usePathname();
  return (
    <nav className="flex gap-1 border-b border-line" aria-label="Terminal">
      {TABS.map((t) => {
        const active = path === t.href;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={`-mb-px border-b-2 px-3 pb-3 text-sm font-medium transition-colors ${
              active ? "border-accent text-ink" : "border-transparent text-muted hover:text-ink"
            }`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
