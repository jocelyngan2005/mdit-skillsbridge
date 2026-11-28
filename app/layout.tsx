import type { Metadata } from "next";
import { Suspense } from "react";
import { ControlBar, Footer, PageNav, TopBar } from "@/components/shell/Shell";
import "./globals.css";

export const metadata: Metadata = {
  title: "SkillsBridge MY",
  description: "From fragmented public data to transparent training-investment priorities.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:bg-white focus:p-2">
          Skip to content
        </a>
        <TopBar />
        <Suspense fallback={<div className="h-[42px] border-b border-line bg-white" />}>
          <PageNav />
          <ControlBar />
        </Suspense>
        <main id="main" className="mx-auto w-full max-w-[1440px] flex-1 px-6 py-6">
          {children}
        </main>
        <Footer />
        <p className="px-6 pb-4 text-center text-[11px] text-ink-3 md:hidden">Best viewed on a desktop screen.</p>
      </body>
    </html>
  );
}
