import type { ReactNode } from "react";
import { Sidebar } from "@/components/docs/Sidebar";

export const metadata = { title: { default: "Docs", template: "%s · Punnet docs" } };

export default function DocsLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid gap-10 lg:grid-cols-[220px_1fr]">
      <aside className="lg:sticky lg:top-24 lg:self-start">
        <details className="rounded-xl border border-line p-4 lg:hidden">
          <summary className="cursor-pointer font-medium">Docs menu</summary>
          <div className="mt-4">
            <Sidebar />
          </div>
        </details>
        <div className="hidden lg:block">
          <Sidebar />
        </div>
      </aside>
      <article className="min-w-0 pb-10">{children}</article>
    </div>
  );
}
