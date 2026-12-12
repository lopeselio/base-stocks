import Link from "next/link";
import type { ReactNode } from "react";
import { basescan } from "@/lib/format";
import { DOCS } from "@/components/docs/nav";

/** Small building blocks for the docs pages, so each page reads like prose. */

export function Title({ children, lead }: { children: ReactNode; lead?: ReactNode }) {
  return (
    <header className="mb-8">
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{children}</h1>
      {lead && <p className="mt-3 max-w-[65ch] text-lg leading-relaxed text-muted">{lead}</p>}
    </header>
  );
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

export function H2({ children }: { children: string }) {
  const id = slug(children);
  return (
    <h2 id={id} className="group mt-12 mb-3 scroll-mt-24 text-xl font-semibold tracking-tight">
      <a href={`#${id}`} className="hover:text-accent-ink">
        {children}
      </a>
    </h2>
  );
}

export function H3({ children }: { children: ReactNode }) {
  return <h3 className="mt-8 mb-2 font-semibold">{children}</h3>;
}

export function P({ children }: { children: ReactNode }) {
  return <p className="my-3 max-w-[70ch] leading-relaxed">{children}</p>;
}

export function List({ items }: { items: ReactNode[] }) {
  return (
    <ul className="my-3 max-w-[70ch] list-disc space-y-1.5 pl-5 leading-relaxed marker:text-muted">
      {items.map((x, i) => (
        <li key={i}>{x}</li>
      ))}
    </ul>
  );
}

export function Steps({ items }: { items: ReactNode[] }) {
  return (
    <ol className="my-3 max-w-[70ch] list-decimal space-y-1.5 pl-5 leading-relaxed marker:font-semibold marker:text-accent-ink">
      {items.map((x, i) => (
        <li key={i}>{x}</li>
      ))}
    </ol>
  );
}

/** Inline code. */
export function C({ children }: { children: ReactNode }) {
  return <code className="rounded bg-tint px-1.5 py-0.5 font-mono text-[0.88em]">{children}</code>;
}

export function Code({ children, label }: { children: string; label?: string }) {
  return (
    <figure className="my-4 overflow-hidden rounded-xl border border-line">
      {label && <figcaption className="border-b border-line bg-tint px-4 py-2 text-xs text-muted">{label}</figcaption>}
      <pre className="overflow-x-auto bg-surface p-4 font-mono text-[13px] leading-relaxed">
        <code>{children.trim()}</code>
      </pre>
    </figure>
  );
}

export function Note({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "warn" }) {
  return (
    <div
      className={`my-5 max-w-[70ch] rounded-xl border-l-4 px-4 py-3 text-sm leading-relaxed ${
        tone === "warn" ? "border-warn bg-tint" : "border-accent bg-tint"
      }`}
    >
      {children}
    </div>
  );
}

export function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="my-4 overflow-x-auto rounded-xl border border-line">
      <table className="w-full min-w-[520px] text-sm">
        <thead className="bg-tint text-left text-xs text-muted">
          <tr>
            {head.map((h) => (
              <th key={h} className="px-4 py-2.5 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-line align-top">
              {r.map((c, j) => (
                <td key={j} className="px-4 py-2.5 leading-relaxed">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A Base address, shortened, linking to Basescan. */
export function Addr({ a }: { a: string }) {
  return (
    <a href={basescan(a)} className="font-mono text-[0.88em] text-accent-ink hover:underline">
      {a.slice(0, 6)}…{a.slice(-4)}
    </a>
  );
}

export function A({ href, children }: { href: string; children: ReactNode }) {
  const internal = href.startsWith("/");
  return internal ? (
    <Link href={href} className="text-accent-ink underline-offset-2 hover:underline">
      {children}
    </Link>
  ) : (
    <a href={href} className="text-accent-ink underline-offset-2 hover:underline">
      {children}
    </a>
  );
}

/** Previous / next links at the foot of a page, from the sidebar order. */
export function Pager({ href }: { href: string }) {
  const flat = DOCS.flatMap((g) => g.pages);
  const i = flat.findIndex((p) => p.href === href);
  const prev = flat[i - 1];
  const next = flat[i + 1];
  return (
    <nav className="mt-16 grid gap-3 border-t border-line pt-6 sm:grid-cols-2">
      {prev ? (
        <Link href={prev.href} className="rounded-xl border border-line p-4 hover:border-accent">
          <span className="text-xs text-muted">Previous</span>
          <span className="block font-medium">{prev.title}</span>
        </Link>
      ) : (
        <span />
      )}
      {next && (
        <Link href={next.href} className="rounded-xl border border-line p-4 text-right hover:border-accent">
          <span className="text-xs text-muted">Next</span>
          <span className="block font-medium">{next.title}</span>
        </Link>
      )}
    </nav>
  );
}
