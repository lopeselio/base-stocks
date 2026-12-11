"use client";

import { useEffect, useRef, useState } from "react";
import { useConnect, useConnection, useConnectors, useDisconnect } from "wagmi";
import { short } from "@/lib/format";

export function ConnectButton() {
  const { address, isConnected } = useConnection();
  const connectors = useConnectors();
  const { connect, isPending } = useConnect();
  const { disconnect } = useDisconnect();
  const [open, setOpen] = useState(false);
  const [hasExtension, setHasExtension] = useState(false);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setHasExtension(typeof window !== "undefined" && "ethereum" in window);
  }, []);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !menu.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  if (isConnected && address) {
    return (
      <button
        onClick={() => disconnect()}
        className="num rounded-md border border-line bg-surface px-3 py-1.5 text-ink hover:border-muted"
        title="Disconnect"
      >
        {short(address)}
      </button>
    );
  }

  const baseAccount = connectors.find((c) => c.id === "baseAccount");
  const injected = connectors.find((c) => c.type === "injected");
  const use = (c: (typeof connectors)[number] | undefined) => {
    setOpen(false);
    if (c) connect({ connector: c });
  };

  return (
    <div ref={menu} className="relative">
      <button
        disabled={isPending}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="rounded-md bg-accent px-3 py-1.5 font-medium text-white hover:bg-accent-hover disabled:opacity-50"
      >
        {isPending ? "Connecting…" : "Connect wallet"}
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 z-20 mt-2 w-72 rounded-xl border border-line bg-surface p-2 text-left shadow-lg"
        >
          <button
            role="menuitem"
            onClick={() => use(baseAccount)}
            className="flex w-full items-start gap-3 rounded-lg p-3 text-left hover:bg-tint"
          >
            <span className="mt-0.5 inline-block h-4 w-4 shrink-0 rounded-[4px] bg-[#0000ff]" aria-hidden />
            <span>
              <span className="block font-medium text-ink">Base Account</span>
              <span className="block text-xs text-muted">Sign in with a passkey. No extension or seed phrase.</span>
            </span>
          </button>
          <button
            role="menuitem"
            disabled={!hasExtension}
            onClick={() => use(injected)}
            className="flex w-full items-start gap-3 rounded-lg p-3 text-left hover:bg-tint disabled:opacity-50 disabled:hover:bg-transparent"
          >
            <span className="mt-0.5 inline-block h-4 w-4 shrink-0 rounded-full border-2 border-muted" aria-hidden />
            <span>
              <span className="block font-medium text-ink">Browser wallet</span>
              <span className="block text-xs text-muted">
                {hasExtension ? "MetaMask, Rabby, Coinbase Wallet extension…" : "No wallet extension found."}
              </span>
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
