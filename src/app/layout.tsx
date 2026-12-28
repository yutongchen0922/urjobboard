import type { Metadata } from "next";
import localFont from "next/font/local";
import Link from "next/link";
import { logout } from "./actions";
import { authEnabled } from "@/lib/auth";
import "./globals.css";

// Inter (SIL Open Font License), bundled so the app needs no font CDN.
const inter = localFont({ src: "./fonts/inter-latin-wght-normal.woff2", weight: "100 900", variable: "--font-inter", display: "swap" });

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Fitboard",
  description: "Design roles from the boards you follow, ranked by how well they fit you.",
  icons: { icon: "/icon.svg" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="min-h-dvh">
        <header className="sticky top-0 z-30 border-b border-hair bg-canvas">
          <div className="mx-auto flex h-14 max-w-[1240px] items-center gap-2 px-4 sm:gap-6 sm:px-8">
            <Link href="/" className="flex items-center gap-2 text-[16px] font-semibold">
              Fitboard
            </Link>
            <nav className="flex items-center text-[14px] sm:gap-1">
              <Link href="/" className="btn btn-ghost btn-sm max-sm:px-2">Board</Link>
              <Link href="/sources" className="btn btn-ghost btn-sm max-sm:px-2">Sources</Link>
              <Link href="/profile" className="btn btn-ghost btn-sm max-sm:px-2">Profile</Link>
            </nav>
            {authEnabled() && (
              <form action={logout} className="ml-auto">
                <button className="btn btn-ghost btn-sm max-sm:px-2">Sign out</button>
              </form>
            )}
          </div>
        </header>
        {children}
      </body>
    </html>
  );
}
