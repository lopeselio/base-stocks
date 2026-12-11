"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { WagmiProvider, createConfig, http } from "wagmi";
import { base } from "wagmi/chains";
import { injected } from "@wagmi/core";
import { baseAccount } from "wagmi/connectors/baseAccount";

export const wagmiConfig = createConfig({
  chains: [base],
  // Base Account first: a passkey smart wallet that needs no extension or seed phrase.
  connectors: [
    baseAccount({ appName: "base-stocks", appLogoUrl: "https://base-stocks-web.vercel.app/icon.svg" }),
    injected(),
  ],
  transports: { [base.id]: http(process.env.NEXT_PUBLIC_BASE_RPC_URL) },
  ssr: true,
});

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </WagmiProvider>
  );
}
