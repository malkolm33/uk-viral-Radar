import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Analytics } from "@vercel/analytics/next";
import CookieConsent from "./CookieConsent";
import AnalyticsScripts from "./AnalyticsScripts";
import PageBeacon from "./PageBeacon";
import SiteFooter from "./SiteFooter";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://ukviralradar.com"),
  title: "UK Viral Radar - Track Which Products Are Rising in the UK",
  description:
    "A UK product watchlist re-scored every day from Google Trends, Wikipedia, eBay UK, Etsy and YouTube data. Built for UK dropshippers and e-commerce sellers.",
  openGraph: {
    title: "UK Viral Radar - Track Which Products Are Rising in the UK",
    description:
      "A UK product watchlist re-scored every day from Google Trends, Wikipedia, eBay UK, Etsy and YouTube data. Built for UK dropshippers and e-commerce sellers.",
    type: "website",
  },
  verification: {
    google: "dG0ZjeP9GtTs6kcRRkusXf1dFkofhSzaxGDEvEve-Z0",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {children}
        <SiteFooter />
        <CookieConsent />
        <Analytics />
        <AnalyticsScripts />
        <PageBeacon />
      </body>
    </html>
  );
}