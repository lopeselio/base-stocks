import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import "./globals.css";
import { Providers } from "./providers";
import { ConnectButton } from "@/components/ConnectButton";
import { BuiltOnBase, Logo } from "@/components/Brand";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://punnet.lopeselio.online"),
  title: { default: "Punnet · stock baskets on Base", template: "%s · Punnet" },
  description:
    "Baskets of Coinbase tokenized stocks on Base. Buy one with USDC, borrow against it on weekends, describe your own and deploy it. Open source.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0b0d" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
        <Providers>
          <header className="sticky top-0 z-10 border-b border-line bg-bg/90 backdrop-blur">
            <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
              <Link href="/" className="flex items-center gap-2 text-lg font-semibold tracking-tight">
                <Logo />
                Punnet
                <span
                  title="Punnet is in beta: contracts are unaudited"
                  className="rounded-full border border-accent px-2 py-0.5 text-[11px] font-medium tracking-normal text-accent-ink"
                >
                  Beta
                </span>
              </Link>
              <nav className="flex items-center gap-5 text-sm text-muted">
                <Link href="/markets" className="hidden hover:text-ink sm:inline">
                  Markets
                </Link>
                <Link href="/terminal" className="hidden hover:text-ink sm:inline">
                  Terminal
                </Link>
                <Link href="/stocks" className="hidden hover:text-ink sm:inline">
                  All stocks
                </Link>
                <Link href="/build" className="hidden hover:text-ink sm:inline">
                  Build a basket
                </Link>
                <Link href="/portfolio" className="hidden hover:text-ink sm:inline">
                  Portfolio
                </Link>
                <Link href="/docs" className="hidden hover:text-ink sm:inline">
                  Docs
                </Link>
                <a href="https://github.com/lopeselio/base-stocks" className="hidden hover:text-ink md:inline">
                  GitHub
                </a>
                <ConnectButton />
              </nav>
            </div>
          </header>
          <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">{children}</main>
          <footer className="mx-auto max-w-6xl space-y-4 border-t border-line px-4 pt-6 pb-10 text-xs leading-relaxed text-muted sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <BuiltOnBase />
              <p className="text-sm">
                Built by{" "}
                <a href="https://github.com/lopeselio" className="font-medium text-ink hover:text-accent-ink">
                  Elio Lopes
                </a>{" "}
                ·{" "}
                <a href="https://x.com/elioCodes" className="font-medium text-ink hover:text-accent-ink">
                  @elioCodes
                </a>
              </p>
            </div>
            <p>
              Punnet is open source (github.com/lopeselio/base-stocks) and was built for Base Stocks Maxxing. Not affiliated with Coinbase or Base. Not financial
              advice. Coinbase Tokenized Stocks are not available to US persons, and trading is disabled for US
              visitors. Prices are Chainlink total-return values that hold their last value when markets are closed.
            </p>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
