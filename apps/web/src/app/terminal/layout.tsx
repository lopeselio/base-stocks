import { SessionClock } from "@/components/terminal/SessionClock";
import { TerminalTabs } from "@/components/terminal/TerminalTabs";

export const metadata = { title: "Terminal" };

export default function TerminalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="text-3xl font-semibold tracking-tight">Terminal</h1>
          <p className="mt-2 leading-relaxed text-muted">
            Tokenized stocks on Base trade 24/7 in Aerodrome pools; their NAV only moves while the US market is open.
            See where the two disagree, what a trade really costs, and which loans a drop would liquidate.
          </p>
        </div>
        <SessionClock />
      </div>
      <TerminalTabs />
      {children}
    </div>
  );
}
