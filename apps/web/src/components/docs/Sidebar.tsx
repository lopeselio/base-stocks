"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { DOCS } from "@/components/docs/nav";

export function Sidebar() {
  const path = usePathname();
  return (
    <nav aria-label="Docs" className="space-y-6 text-sm">
      {DOCS.map((g) => (
        <div key={g.group}>
          <p className="mb-2 font-semibold">{g.group}</p>
          <ul className="space-y-0.5 border-l border-line">
            {g.pages.map((p) => {
              const on = path === p.href;
              return (
                <li key={p.href}>
                  <Link
                    href={p.href}
                    aria-current={on ? "page" : undefined}
                    className={`-ml-px block border-l-2 py-1 pl-3 ${
                      on ? "border-accent font-medium text-accent-ink" : "border-transparent text-muted hover:text-ink"
                    }`}
                  >
                    {p.title}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
