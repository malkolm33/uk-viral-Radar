import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  alternates: { canonical: "/compare" },
  title: "UK Viral Radar vs Other Trend Tools - Compare Pricing & Features",
  description:
    "A plain comparison of UK Viral Radar with larger product-research tools: price, size, what the data covers and what it does not.",
  openGraph: {
    title: "UK Viral Radar vs Other Trend Tools - Compare Pricing & Features",
    description:
      "A plain comparison of UK Viral Radar with larger product-research tools: price, size, what the data covers and what it does not.",
    type: "website",
  },
};

const comparisonRows = [
  {
    feature: "Monthly price",
    us: "£9.99/mo, VAT included",
    others: "Usually higher - check each tool's own pricing page",
  },
  {
    feature: "Size",
    us: "A hand-picked watchlist of about 40 products",
    others: "Often databases of thousands or millions of products",
  },
  {
    feature: "What the data covers",
    us: "UK search interest (Google Trends), YouTube and Wikipedia for the score; eBay UK and Etsy listing counts for competition. Refreshed daily.",
    others: "Often sales estimates, ad libraries and supplier data, which we do not have",
  },
  {
    feature: "UK focus",
    us: "UK search interest and eBay UK listings are UK data; Wikipedia views and Etsy counts are worldwide",
    others: "Varies by tool",
  },
  {
    feature: "Free access",
    us: "Top 3 products, refreshed daily, no card required, plus a 7-day Pro trial without a card",
    others: "Often a short trial; terms vary",
  },
];

const whyUsPoints = [
  {
    title: "A small UK watchlist",
    description:
      "We track a short, hand-picked list rather than a huge catalogue, and we show the UK search and eBay UK figures behind every score so you can judge them yourself.",
  },
  {
    title: "One score, three measured signals",
    description:
      "UK search growth, growth in new YouTube videos and Wikipedia page views are combined into one Viral Score, with a penalty when eBay UK is already crowded. No estimated numbers go into it.",
  },
  {
    title: "One simple price",
    description:
      "£9.99/month, one plan, cancel any time - and a 7-day trial that needs no card.",
  },
];

export default function ComparePage() {
  return (
    <main className="min-h-screen bg-[#F7F8FA] px-6 py-10 sm:px-10">
      <div className="mx-auto max-w-4xl">
        <header className="mb-10 flex flex-wrap items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#0F172A] text-sm font-bold text-white">
              R
            </div>
            <span className="text-sm font-semibold text-[#0F172A]">UK Viral Radar</span>
          </Link>
          <Link href="/" className="text-sm text-[#64748B] hover:text-[#0F172A]">
            Back to home
          </Link>
        </header>

        <h1 className="text-3xl font-bold tracking-tight text-[#0F172A] sm:text-4xl">
          UK Viral Radar vs Other Trend Research Tools
        </h1>
        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-[#64748B] sm:text-base">
          UK Viral Radar is a small, low-cost tool for one job: watching a short list of products for
          signs of rising UK interest. Larger product-research tools do much more - and cost more.
          This page sets out plainly what you get here and what you do not.
        </p>

        <div className="mt-10 overflow-x-auto rounded-lg border border-[#E4E7EC] bg-white">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead>
              <tr className="border-b border-[#E4E7EC] bg-[#F7F8FA]">
                <th scope="col" className="px-5 py-3 font-semibold text-[#0F172A]">
                  Feature
                </th>
                <th scope="col" className="px-5 py-3 font-semibold text-[#16A34A]">
                  UK Viral Radar
                </th>
                <th scope="col" className="px-5 py-3 font-semibold text-[#64748B]">
                  Larger research tools
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC]">
              {comparisonRows.map((row) => (
                <tr key={row.feature}>
                  <th scope="row" className="px-5 py-4 text-left font-medium text-[#0F172A]">
                    {row.feature}
                  </th>
                  <td className="px-5 py-4 text-[#0F172A]">{row.us}</td>
                  <td className="px-5 py-4 text-[#64748B]">{row.others}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <section className="mt-14">
          <h2 className="text-xl font-bold tracking-tight text-[#0F172A] sm:text-2xl">
            What is different
          </h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            {whyUsPoints.map((point) => (
              <div key={point.title} className="rounded-lg border border-[#E4E7EC] bg-white p-5">
                <h3 className="text-sm font-semibold text-[#0F172A]">{point.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#64748B]">{point.description}</p>
              </div>
            ))}
          </div>
        </section>

        <div className="mt-14 flex flex-col items-center gap-4 rounded-lg border border-[#16A34A]/30 bg-[#16A34A]/5 p-8 text-center sm:p-10">
          <h2 className="text-lg font-semibold text-[#0F172A] sm:text-xl">
            See it for yourself - free, no card required
          </h2>
          <Link
            href="/login"
            className="rounded-full bg-[#15803D] px-6 py-3 text-sm font-semibold text-white"
          >
            Try UK Viral Radar Free
          </Link>
        </div>
      </div>
    </main>
  );
}
