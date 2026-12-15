import Link from "next/link";
import type { Metadata } from "next";
import { SITE_URL, SITE_NAME, jsonLd } from "../lib/site";
import { getWeeklyMovers, WEEKLY_TOP, type Mover } from "../lib/weekly-movers";
import NewsletterSignup from "../NewsletterSignup";

// One page, rewritten in place every week from Monday's score snapshot. It
// replaced the separate weekly blog posts, so the same address keeps earning
// links and search history instead of starting again each week.
export const revalidate = 3600;

const TITLE = "Fastest Rising UK Products This Week - UK Viral Radar";
const DESCRIPTION =
  "The 12 products with the strongest UK momentum this week, from UK search growth, new YouTube videos and Wikipedia views. Updated every Monday.";

export const metadata: Metadata = {
  alternates: { canonical: "/uk-rising-products" },
  title: TITLE,
  description: DESCRIPTION,
  openGraph: { title: TITLE, description: DESCRIPTION, type: "article" },
};

function longDate(iso: string): string {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

function signed(value: number | null): string {
  if (value === null) return "no data";
  return `${value > 0 ? "+" : ""}${Math.round(value)}%`;
}

const BAND_STYLE: Record<string, string> = {
  Breakout: "bg-[#DCFCE7] text-[#166534]",
  Rising: "bg-[#CCFBF1] text-[#0F766E]",
  "Early signs": "bg-[#E0F2FE] text-[#075985]",
  "Quiet this week": "bg-[#F1F5F9] text-[#475569]",
};

function change(m: Mover): string {
  if (m.previousScore === null) return "New this week";
  const diff = m.score - m.previousScore;
  if (diff === 0) return "No change";
  return `${diff > 0 ? "Up" : "Down"} ${Math.abs(diff)} points`;
}

// A short, plain summary built only from the numbers on the page.
function summary(movers: Mover[], tracked: number, hasPrevious: boolean): string {
  const top = movers[0];
  const rising = movers.filter((m) => m.score >= 50).length;
  const parts = [`${top.name} has the highest Viral Score of the ${tracked} products we track, at ${top.score} out of 100.`];
  if (rising === 0) parts.push("No product reached the Rising level (50 or more) this week, so treat everything below as early signs, not as a call to buy stock.");
  else parts.push(`${rising} of the top ${movers.length} reached the Rising level (50 or more).`);
  if (hasPrevious) {
    const withBefore = movers.filter((m) => m.previousScore !== null);
    const biggest = [...withBefore].sort((a, b) => b.score - (b.previousScore ?? 0) - (a.score - (a.previousScore ?? 0)))[0];
    if (biggest && biggest.score - (biggest.previousScore ?? 0) > 0) {
      parts.push(`The biggest climb since last week is ${biggest.name}, up ${biggest.score - (biggest.previousScore ?? 0)} points.`);
    }
  }
  return parts.join(" ");
}

export default async function UkRisingProductsPage() {
  const data = await getWeeklyMovers();

  const schema = data
    ? {
        "@context": "https://schema.org",
        "@type": "Article",
        headline: "Fastest rising UK products this week",
        description: DESCRIPTION,
        dateModified: data.day,
        mainEntityOfPage: `${SITE_URL}/uk-rising-products`,
        author: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
        publisher: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
        about: {
          "@type": "ItemList",
          name: `Fastest rising UK products, week of ${longDate(data.day)}`,
          numberOfItems: data.movers.length,
          itemListElement: data.movers.map((m) => ({ "@type": "ListItem", position: m.rank, name: m.name })),
        },
      }
    : null;

  return (
    <main className="min-h-screen bg-[#F7F8FA] px-6 py-10 sm:px-10">
      {schema && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(schema) }} />}
      <div className="mx-auto max-w-4xl">
        <header className="mb-10 flex flex-wrap items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#0D9488] text-sm font-bold text-white">R</div>
            <span className="text-sm font-semibold text-[#0F172A]">{SITE_NAME}</span>
          </Link>
          <Link href="/dashboard" className="text-sm text-[#475569] hover:text-[#0F172A]">Daily rankings</Link>
        </header>

        <h1 className="text-3xl font-bold tracking-tight text-[#0F172A] sm:text-4xl">Fastest rising UK products this week</h1>

        {!data ? (
          <section className="mt-8 rounded-2xl border border-[#E4E7EC] bg-white p-6">
            <p className="text-base leading-relaxed text-[#475569]">
              This week&apos;s list is being prepared. The first three products of today&apos;s ranking are free to see on the{" "}
              <Link href="/dashboard" className="font-medium text-[#0F766E] underline">daily rankings</Link> page.
            </p>
          </section>
        ) : (
          <>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#475569]">
              Week of {longDate(data.day)}. These are the {data.movers.length} products with the strongest UK momentum out of the{" "}
              {data.tracked} on our watchlist, ranked by Viral Score. This page is updated every Monday; the address stays the same.
            </p>

            <section className="mt-8 overflow-hidden rounded-2xl border-2 border-[#14B8A6] bg-[#F0FDFA] shadow-sm">
              <h2 className="bg-[#0D9488] px-5 py-3 text-sm font-semibold text-white">This week in short · {longDate(data.day)}</h2>
              <p className="px-5 py-4 text-sm leading-relaxed text-[#0F172A]">{summary(data.movers, data.tracked, !!data.previousDay)}</p>
            </section>

            <section className="mt-8" aria-labelledby="top-list">
              <h2 id="top-list" className="text-xl font-bold tracking-tight text-[#0F172A]">The top {data.movers.length}</h2>
              <ol className="mt-4 space-y-3">
                {data.movers.map((m) => (
                  <li key={m.name} className="rounded-xl border border-[#E4E7EC] bg-white p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-base font-semibold text-[#0F172A]">
                        <span className="mr-2 text-[#64748B]">#{m.rank}</span>
                        {m.name}
                      </h3>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        {m.category && <span className="rounded-full bg-[#F1F5F9] px-2 py-0.5 font-medium text-[#334155]">{m.category}</span>}
                        <span className={`rounded-full px-2 py-0.5 font-medium ${BAND_STYLE[m.band] ?? BAND_STYLE["Quiet this week"]}`}>{m.band}</span>
                      </div>
                    </div>
                    <div className="mt-3 flex items-center gap-3">
                      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#E2E8F0]" role="img" aria-label={`Viral Score ${m.score} out of 100`}>
                        <div className="h-full rounded-full bg-[#0D9488]" style={{ width: `${Math.max(2, Math.min(100, m.score))}%` }} />
                      </div>
                      <span className="w-16 text-right text-sm font-semibold tabular-nums text-[#0F172A]">{m.score}/100</span>
                    </div>
                    <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-[#475569] sm:grid-cols-5">
                      <div><dt className="text-[#64748B]">UK searches</dt><dd className="font-medium text-[#0F172A]">{signed(m.searchGrowth)}</dd></div>
                      <div><dt className="text-[#64748B]">YouTube videos</dt><dd className="font-medium text-[#0F172A]">{signed(m.youtubeGrowth)}</dd></div>
                      <div><dt className="text-[#64748B]">Wikipedia views</dt><dd className="font-medium text-[#0F172A]">{signed(m.wikiGrowth)}</dd></div>
                      <div><dt className="text-[#64748B]">Competition</dt><dd className="font-medium text-[#0F172A]">{m.competition || "no data"}</dd></div>
                      <div><dt className="text-[#64748B]">Since last week</dt><dd className="font-medium text-[#0F172A]">{data.previousDay ? change(m) : "First week"}</dd></div>
                    </dl>
                  </li>
                ))}
              </ol>
              <p className="mt-3 text-xs leading-relaxed text-[#64748B]">
                Growth is week on week: the last 7 days against the 7 before, measured on {longDate(data.day)}. Competition is a level
                worked out from eBay UK and Etsy listing volume. &quot;No data&quot; means the source gave no figure.
              </p>
            </section>

            <section className="mt-10 rounded-2xl border border-[#E4E7EC] bg-white p-6" aria-labelledby="how-to-read">
              <h2 id="how-to-read" className="text-xl font-bold tracking-tight text-[#0F172A]">How to read this list</h2>
              <div className="mt-3 space-y-3 text-sm leading-relaxed text-[#475569]">
                <p>
                  The Viral Score runs from 0 to 100. A product with a flat week starts at 25. Week-on-week growth in UK searches counts
                  for half, growth in new YouTube videos and Wikipedia page views makes up the rest, and points are taken off when eBay
                  UK is already crowded. The labels are Breakout (75 and above), Rising (50 to 74), Early signs (25 to 49) and Quiet
                  this week (below 25).
                </p>
                <p>
                  What this list is not: it does not contain sales figures, prices or TikTok data, and it covers only the {data.tracked}{" "}
                  products on our watchlist. It measures interest, which often moves before sales, but sales do not always follow. Use it
                  as a prompt to investigate a product, then check how crowded the market is before buying stock.
                </p>
                <p>
                  The full method is on the <Link href="/about" className="font-medium text-[#0F766E] underline">About and method</Link> page. To check
                  any product yourself, use the free{" "}
                  <Link href="/tools/saturation-checker" className="font-medium text-[#0F766E] underline">saturation checker</Link>.
                </p>
              </div>
            </section>

            <section className="mt-8 rounded-2xl border border-[#BAE6FD] bg-[#F0F9FF] p-6">
              <h2 className="text-lg font-bold tracking-tight text-[#0F172A]">Want today&apos;s ranking, not Monday&apos;s?</h2>
              <p className="mt-2 text-sm leading-relaxed text-[#475569]">
                This page changes once a week. The daily rankings page re-scores all {data.tracked} products every day. The first three are
                free; the full list is on Pro (£9.99 a month), and new accounts can try it free for 7 days without a card.
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <Link href="/dashboard" className="rounded-md bg-[#0F766E] px-4 py-2 text-sm font-semibold text-white">See daily rankings</Link>
                <Link href="/login?mode=signup" className="rounded-md border border-[#0F766E] bg-white px-4 py-2 text-sm font-semibold text-[#0F766E]">Start 7-day free trial</Link>
              </div>
            </section>

            {data.past.length > 0 && (
              <section className="mt-10" aria-labelledby="earlier-weeks">
                <h2 id="earlier-weeks" className="text-xl font-bold tracking-tight text-[#0F172A]">Earlier weeks</h2>
                <p className="mt-2 text-sm text-[#475569]">The three highest scores on each earlier Monday, kept as they were on the day.</p>
                <ul className="mt-4 divide-y divide-[#E4E7EC] rounded-xl border border-[#E4E7EC] bg-white">
                  {data.past.map((week) => (
                    <li key={week.day} className="grid gap-1 px-4 py-3 text-sm sm:grid-cols-[190px_1fr] sm:gap-4">
                      <span className="font-medium text-[#0F172A]">Week of {longDate(week.day)}</span>
                      <span className="text-[#475569]">{week.top.map((t) => `${t.name} (${t.score})`).join(" · ")}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}

        <div className="mt-10">
          <NewsletterSignup source="weekly" />
        </div>
      </div>
    </main>
  );
}
