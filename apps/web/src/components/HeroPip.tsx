import { Pip } from "@/components/Pip";

/** Pip on the landing page: drops in, then idles. Asleep while stock markets are closed, because the basket isn't. */
export function HeroPip({ closed }: { closed: boolean }) {
  return (
    <div className="hero-pip pointer-events-none absolute top-16 right-0 hidden w-[230px] flex-col items-center lg:flex" aria-hidden>
      <div className="hero-pip-bubble mb-3 rounded-2xl border border-line bg-surface px-4 py-2.5 text-center text-sm leading-snug shadow-sm">
        {closed ? "Markets are closed. Your basket isn\u2019t." : "Markets are open. Prices from Chainlink."}
      </div>
      <div className="hero-pip-body">
        <div className="pip-idle">
          <Pip mood={closed ? "asleep" : "awake"} size={190} live />
        </div>
      </div>
      <span className="hero-pip-shadow" />
    </div>
  );
}
