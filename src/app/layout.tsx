import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Instrument_Sans } from "next/font/google";
import { Analytics } from "@/components/Analytics";
import "./globals.css";

const sans = Instrument_Sans({
  variable: "--font-instrument-sans",
  subsets: ["latin"],
  display: "swap",
  weight: ["400", "500", "600", "700"],
});

/**
 * The display face. A grotesque rather than a serif: it is more compact at the
 * same reading size, which matters when the headline sits beside a live editor
 * rather than on an empty page, and it does not pull the whole design towards
 * the editorial look every second landing page is wearing.
 */
const display = Bricolage_Grotesque({
  variable: "--font-display-face",
  subsets: ["latin"],
  display: "swap",
  // Loaded as a variable font so the width and optical-size axes are live;
  // next/font only allows `axes` when the weight is left variable.
  axes: ["opsz", "wdth"],
});

export const SITE = {
  name: "Codeshots",
  tagline: "Format, set and share a code snippet",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "https://codeshots.app",
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: {
    default: "Codeshots — format a code snippet and set it as a shareable image",
    template: "%s — Codeshots",
  },
  description:
    "Paste a snippet in any language. Codeshots runs the language's real formatter, colours it with VS Code's own engine, and exports a vector-sharp image or a live embed people can still copy from.",
  applicationName: SITE.name,
  keywords: [
    "code screenshot",
    "code snippet image",
    "code to image",
    "syntax highlighting",
    "code formatter",
    "share code snippet",
    "code image generator",
  ],
  authors: [{ name: SITE.name }],

  /*
   * The tab icon is the wordmark's own mark.
   *
   * Next will serve any `icon.*` it finds in `app/`, which is how a leftover
   * `favicon.ico` from the starter template ended up representing the product
   * in every tab and bookmark — an orange arrow that appears nowhere else on
   * the site. These are generated from the same three crop marks the logo is
   * drawn with, by `scripts/brand.mts`.
   */
  icons: {
    icon: [
      { url: "/brand/icon.svg", type: "image/svg+xml" },
      { url: "/brand/icon.png", sizes: "32x32", type: "image/png" },
    ],
    apple: [{ url: "/brand/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },

  openGraph: {
    type: "website",
    siteName: SITE.name,
    url: SITE.url,
    title: "Codeshots — format a code snippet and set it as a shareable image",
    description:
      "Paste a snippet in any language. Real formatters, VS Code's highlighting, and a vector export that stays sharp at any size.",
    /*
     * A real export, not a mock-up.
     *
     * The card declared `summary_large_image` and then named no image, so
     * every link to this site rendered as a bare row of text — the best free
     * placement there is, spent on nothing. This one is produced by the same
     * renderer the Save button runs, at the 1200×630 all three networks read,
     * so the preview is a sample of the output rather than a picture of the
     * app.
     */
    images: [
      {
        url: "/brand/og.png",
        width: 1200,
        height: 630,
        alt: "A Codeshots export: a TypeScript retry function in a dark editor window on a blue canvas.",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Codeshots — format a code snippet and set it as a shareable image",
    description:
      "Paste a snippet in any language. Real formatters, VS Code's highlighting, and a vector export that stays sharp at any size.",
    images: ["/brand/og.png"],
  },
  robots: { index: true, follow: true },
  alternates: { canonical: "/" },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${display.variable} h-full antialiased`}>
      <head>
        {/* The code faces are needed the moment a snippet renders, and a swap
            mid-render would reflow the one thing on the page people are looking
            at. Only the default face is preloaded; the rest come on demand. */}
        <link
          rel="preload"
          href="/fonts/jetbrains-mono-400-normal.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
      </head>
      <body className="min-h-full bg-void text-chalk">
        {children}
        <Analytics />
      </body>
    </html>
  );
}
