import type { Metadata } from "next";
import { headers } from "next/headers";
import "./globals.css";

const appUrl =
  process.env.NEXT_PUBLIC_APP_URL && process.env.NEXT_PUBLIC_APP_URL.startsWith("http")
    ? process.env.NEXT_PUBLIC_APP_URL
    : "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: {
    default: "CodeSprint — Hackathon Rush",
    template: "%s | CodeSprint",
  },
  description:
    "Lead your team through a simulated hackathon. Pick a problem, assemble your stack, build features, survive random events, pitch to judges, and earn your final grade.",
  icons: {
    icon: "/favicon.svg",
  },
  keywords: [
    "hackathon simulation",
    "developer game",
    "nextjs",
    "typescript",
    "strategy game",
  ],
  openGraph: {
    type: "website",
    locale: "en_US",
    title: "CodeSprint — Hackathon Rush",
    description:
      "Lead your crew through an 11-round hackathon simulation from team assembly to demo day judging.",
    siteName: "CodeSprint",
  },
  twitter: {
    card: "summary_large_image",
    title: "CodeSprint — Hackathon Rush",
    description:
      "Lead your crew through an 11-round hackathon simulation from team assembly to demo day judging.",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Reading x-nonce opts layout into dynamic SSR so Next.js injects the per-request CSP nonce
  const nonce = headers().get("x-nonce") ?? undefined;

  return (
    <html lang="en" data-csp-nonce={nonce ? "active" : "none"}>
      <body className="min-h-screen bg-background font-sans text-foreground antialiased selection:bg-amber-500 selection:text-black">
        {children}
      </body>
    </html>
  );
}
