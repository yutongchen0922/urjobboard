import type { Metadata } from "next";
import localFont from "next/font/local";
import Link from "next/link";
import { logout } from "./actions";
import { authEnabled } from "@/lib/auth";
import "./globals.css";

// Inter and Inter Tight (SIL Open Font License), bundled so the app needs no font CDN.
const inter = localFont({ src: "./fonts/inter-latin-wght-normal.woff2", weight: "100 900", variable: "--font-inter", display: "swap" });
const display = localFont({ src: "./fonts/inter-tight-latin-wght-normal.woff2", weight: "100 900", variable: "--font-display-face", display: "swap" });

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Fitboard",
  description: "Design roles from the boards you follow, ranked by how well they fit you.",
  icons: { icon: "/icon.svg" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${display.variable}`}>
      <body className="min-h-dvh">
        <header className="sticky top-0 z-30 bg-canvas/85 backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-[1240px] items-center gap-6 px-5 sm:px-8">
            <Link href="/" className="flex items-center gap-2 text-[17px] font-medium tracking-tight">
              <span className="orb h-5 w-5" data-tone="strong" aria-hidden />
              Fitboard
            </Link>
            <nav className="flex items-center gap-1 text-[14px]">
              <Link href="/" className="btn btn-ghost btn-sm">Board</Link>
              <Link href="/sources" className="btn btn-ghost btn-sm">Sources</Link>
              <Link href="/profile" className="btn btn-ghost btn-sm">Profile</Link>
            </nav>
            {authEnabled() && (
              <form action={logout} className="ml-auto">
                <button className="btn btn-ghost btn-sm">Sign out</button>
              </form>
            )}
          </div>
        </header>
        {children}
      </body>
    </html>
  );
}
