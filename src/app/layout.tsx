import type { Metadata } from "next";
import Script from "next/script";
import { Pirata_One, Texturina } from "next/font/google";
import "./globals.css";
import { billFontVariables } from "@/lib/billFonts";
import { profile } from "@/data/profile";

// Gothic but legible throughout: Pirata One for the name and headings, the
// Texturina textura for everything else. globals.css maps --font-mono onto
// Texturina too.
const gothic = Pirata_One({ subsets: ["latin"], variable: "--font-display", weight: "400" });
const textura = Texturina({ subsets: ["latin"], variable: "--font-sans" });

/**
 * The site's public address, for absolute share-image URLs. Set
 * NEXT_PUBLIC_SITE_URL in the deployment (e.g. https://your-name.dev); on
 * Vercel the production domain is picked up automatically.
 */
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL
  ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");

const description = profile.description;

// The share card itself is app/opengraph-image.jpg (and twitter-image.jpg).
export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: `${profile.name} — ${profile.role}`,
  description,
  openGraph: { type: "website", title: `${profile.name} — ${profile.role}`, description, siteName: profile.name },
  twitter: { card: "summary_large_image", title: `${profile.name} — ${profile.role}`, description },
};

const SKIP_INTRO = 'try{if(/[?&]scene=/.test(location.search)||sessionStorage.getItem("crow-club:noticed")==="1")document.documentElement.setAttribute("data-skip-intro","")}catch(e){}';

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // The Six of Crows notice shows once a session: when a scene is picked
  // (/?scene=n) or it was already seen, this marks <html> before first paint so
  // it never flashes (InspirationNotice). Next puts beforeInteractive scripts in
  // <head>; suppressHydrationWarning covers the attribute it may add.
  return <html lang="en" className={`${gothic.variable} ${textura.variable} ${billFontVariables}`} suppressHydrationWarning><body>
    <Script id="skip-intro" strategy="beforeInteractive">{SKIP_INTRO}</Script>
    {children}
  </body></html>;
}
