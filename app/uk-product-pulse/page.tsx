import Link from "next/link";
import type { Metadata } from "next";
import { SITE_URL, SITE_NAME, jsonLd } from "../lib/site";
import { getPulse, signed, stamp, longDate, GROWTH_CAP, type Pulse, type PulseMover } from "../lib/pulse";
import NewsletterSignup from "../NewsletterSignup";

// "UK Product Pulse": a visual summary rebuilt from the daily figures. Nothing
// here is edited by hand; it follows the data job.
export const revalidate = 3600;

const TITLE = "UK Product Pulse: Daily Interest Signals for 39 Products - UK Viral Radar";
const DESCRIPTION =
  "How many tracked products are rising in UK search interest today, which signal is moving, and which scores changed most. Updated daily.";

export const metadata: Metadata = {
  alternates: { canonical: "/uk-product-pulse" },
  title: TITLE,
  description: DESCRIPTION,
  openGraph: { title: TITLE, description: DESCRIPTION, type: "article" },
};

const UP = { ink: "#1D4ED8", tint: "#DBEAFE" };
const DOWN = { ink: "#B91C1C", tint: "#FEE2E2" };
const FLAT = { ink: "#475569", tint: "#F1F5F9" };
const tone = (v: number | null, band = 5) => (v === null ? FLAT : v > band ? UP : v < -band ? DOWN : FLAT);
const arrow = (v: number | null, band = 0) => (v === null ? "" : v > band ? "▲ " : v < -band ? "▼ " : "");

function Delta({ now, before, unit }: { now: number | null; before: number | null; unit: string }) {
  if (now === null || before === null) return null;
  const diff = Math.round(now - before);
  const t = tone(diff, 0);
  return (
    <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ color: t.ink, backgroundColor: t.tint }}>
      {diff === 0 ? "no change" : `${arrow(diff)}${Math.abs(diff)}${unit}`} vs previous day
    </span>
  );
}

// A small bar that grows left (down) or right (up) from a centre line.
function Diverging({ value, max }: { value: number | null; max: number }) {
  const v = value === null ? 0 : Math.max(-max, Math.min(max, value));
  const width = `${(Math.abs(v) / max) * 50}%`;
  const t = tone(value, 0);
  return (
    <div className="relative h-2.5 w-full rounded-full bg-[#F1F5F9]" aria-hidden="true">
      <div className="absolute left-1/2 top-0 h-full w-px bg-[#94A3B8]" />
      {value !== null && v !== 0 && (
        <div className="absolute top-0 h-full rounded-full" style={{ width, backgroundColor: t.ink, ...(v > 0 ? { left: "50%" } : { right: "50%" }) }} />
      )}
    </div>
  );
}

function MoverRow({ m, max }: { m: PulseMover; max: number }) {
  const t = m.change > 0 ? UP : DOWN;
  const width = `${Math.max(18, (Math.abs(m.change) / max) * 100)}%`;
  return (
    <li className="rounded-lg" style={{ backgroundColor: "#F8FAFC" }}>
      <div className="flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm" style={{ width, minWidth: "min(100%, 15rem)", backgroundColor: t.tint }}>
        <span className="truncate font-medium text-[#0F172A]">
          {m.locked && <span aria-hidden="true">🔒 </span>}
          {m.label}
          {m.locked && <span className="sr-only"> (name shown in the full ranking)</span>}
        </span>
        <span className="shrink-0 font-semibold tabular-nums" style={{ color: t.ink }}>
          {arrow(m.change)}{Math.abs(m.change)} pts
        </span>
      </div>
    </li>
  );
}

function Sparkline({ series }: { series: Pulse["averageSeries"] }) {
  const w = 280, h = 56, pad = 4;
  const values = series.map((p) => p.value);
  const min = Math.min(...values), max = Math.max(...values);
  const span = max - min || 1;
  const pts = series.map((p, i) => `${pad + (i * (w - 2 * pad)) / (series.length - 1)},${h - pad - ((p.value - min) / span) * (h - 2 * pad)}`);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-14 w-full" role="img">
      <title>{`Average Viral Score, ${longDate(series[0].day)} to ${longDate(series[series.length - 1].day)}: from ${values[0]} to ${values[values.length - 1]}`}</title>
      <polyline points={pts.join(" ")} fill="none" stroke="#0D9488" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export default async function UkProductPulsePage() {
  const pulse = await getPulse();

  const schema = pulse
    ? {
        "@context": "https://schema.org",
        "@type": "Article",
        headline: "UK Product Pulse",
        description: DESCRIPTION,
        dateModified: pulse.day,
        mainEntityOfPage: `${SITE_URL}/uk-product-pulse`,
        author: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
        publisher: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
      }
    : null;

  const counted = pulse ? pulse.tracked - pulse.mood.noData : 0;
  const moodParts = pulse
    ? [
        { label: "Falling", n: pulse.mood.falling, c: DOWN },
        { label: "Flat", n: pulse.mood.flat, c: FLAT },
        { label: "Rising", n: pulse.mood.rising, c: UP },
      ]
    : [];
  const moverMax = pulse ? Math.max(1, ...[...pulse.moversUp, ...pulse.moversDown].map((m) => Math.abs(m.change))) : 1;

  return (
    <main className="min-h-screen bg-[#F0F9FF] px-6 py-10 sm:px-10">
      {schema && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(schema) }} />}
      <div className="mx-auto max-w-5xl">
        <header className="mb-10 flex flex-wrap items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#0D9488] text-sm font-bold text-white">R</div>
            <span className="text-sm font-semibold text-[#0F172A]">{SITE_NAME}</span>
          </Link>
          <Link href="/dashboard" className="text-sm text-[#475569] hover:text-[#0F172A]">Daily rankings</Link>
        </header>

        <h1 className="text-3xl font-bold tracking-tight text-[#0F172A] sm:text-4xl">UK Product Pulse</h1>

        {!pulse ? (
          <section className="mt-8 rounded-2xl border border-[#BAE6FD] bg-white p-6">
            <p className="text-base leading-relaxed text-[#475569]">
              Today&apos;s pulse is being prepared. The first three products of today&apos;s ranking are free to see on the{" "}
              <Link href="/dashboard" className="font-medium text-[#0F766E] underline">daily rankings</Link> page.
            </p>
          </section>
        ) : (
          <>
            <p className="mt-3 text-sm text-[#475569]">
              Updated {stamp(pulse)} · {pulse.tracked} products tracked · day {pulse.historyDays} of score history · next update tomorrow morning
            </p>
            <p className="mt-4 max-w-3xl text-base leading-relaxed text-[#0F172A]">{pulse.summary}</p>

            <div className="mt-8 grid gap-5 lg:grid-cols-12">
              {/* Market mood */}
              <section className="rounded-2xl border border-[#BAE6FD] bg-white p-5 lg:col-span-5" aria-labelledby="mood">
                <h2 id="mood" className="text-sm font-semibold uppercase tracking-wide text-[#0F766E]">Market mood</h2>
                <p className="mt-2 text-3xl font-bold text-[#0F172A]">
                  {pulse.mood.rising} <span className="text-lg font-semibold text-[#475569]">of {counted} rising</span>
                </p>
                <div className="mt-2">
                  <Delta now={pulse.mood.rising} before={pulse.mood.previousRising} unit="" />
                </div>
                <div className="mt-4 flex h-9 w-full overflow-hidden rounded-lg" role="img" aria-label={`${pulse.mood.falling} falling, ${pulse.mood.flat} flat, ${pulse.mood.rising} rising`}>
                  {moodParts.filter((p) => p.n > 0).map((p) => (
                    <div key={p.label} className="flex items-center justify-center text-xs font-semibold" style={{ flexGrow: p.n, flexBasis: 0, minWidth: "2.25rem", backgroundColor: p.c.tint, color: p.c.ink }}>
                      {p.n}
                    </div>
                  ))}
                </div>
                <div className="mt-2 flex justify-between text-[11px] font-medium">
                  <span style={{ color: DOWN.ink }}>▼ Falling</span>
                  <span style={{ color: FLAT.ink }}>Flat (within 5%)</span>
                  <span style={{ color: UP.ink }}>▲ Rising</span>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-[#475569]">
                  UK search interest, last 7 days against the 7 before.
                  {pulse.mood.noData > 0 ? ` ${pulse.mood.noData} products had no search figure today.` : ""}
                </p>
              </section>

              {/* Signal mix */}
              <section className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] p-5 lg:col-span-7" aria-labelledby="signals">
                <h2 id="signals" className="text-sm font-semibold uppercase tracking-wide text-[#0F766E]">Signal mix</h2>
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  {pulse.signals.map((s) => {
                    const t = tone(s.median);
                    return (
                      <div key={s.key} className="rounded-xl border border-[#D1FAE5] bg-white p-4">
                        <p className="text-xs font-medium text-[#475569]">{s.label}</p>
                        <p className="mt-1 text-2xl font-bold tabular-nums" style={{ color: t.ink }}>
                          {arrow(s.median, 5)}{signed(s.median).replace(/^[+-]/, (m) => (m === "-" ? "−" : "+"))}
                        </p>
                        <div className="mt-2"><Diverging value={s.median} max={50} /></div>
                        <p className="mt-2 text-[11px] text-[#475569]">median of {s.counted} products</p>
                        {pulse.leading === s.key && (s.median ?? 0) > 0 && (
                          <p className="mt-2 inline-block rounded-full bg-[#CCFBF1] px-2 py-0.5 text-[11px] font-semibold text-[#0F766E]">Leading this week</p>
                        )}
                      </div>
                    );
                  })}
                </div>
                <p className="mt-3 text-xs leading-relaxed text-[#475569]">
                  Week on week. Medians are used because small bases exaggerate percentages; figures are capped at {GROWTH_CAP}%.
                </p>
              </section>

              {/* Category heat strip */}
              <section className="rounded-2xl border border-[#BAE6FD] bg-white p-5 lg:col-span-7" aria-labelledby="categories">
                <h2 id="categories" className="text-sm font-semibold uppercase tracking-wide text-[#0F766E]">By category</h2>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full min-w-[26rem] border-separate border-spacing-1 text-sm">
                    <thead>
                      <tr className="text-left text-[11px] font-medium text-[#475569]">
                        <th scope="col" className="px-2 py-1 font-medium">Category</th>
                        <th scope="col" className="px-2 py-1 text-center font-medium">Searches</th>
                        <th scope="col" className="px-2 py-1 text-center font-medium">YouTube</th>
                        <th scope="col" className="px-2 py-1 text-center font-medium">Wikipedia</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pulse.categories.map((c) => (
                        <tr key={c.name}>
                          <th scope="row" className="px-2 py-2 text-left font-medium text-[#0F172A]">
                            {c.name}{" "}
                            <span className="ml-1 rounded-full bg-[#F1F5F9] px-1.5 py-0.5 text-[11px] font-medium text-[#475569]">{c.products}</span>
                          </th>
                          {[c.search, c.youtube, c.wiki].map((v, i) => {
                            const t = tone(v);
                            return (
                              <td key={i} className="rounded-md px-2 py-2 text-center font-semibold tabular-nums" style={{ backgroundColor: t.tint, color: t.ink }}>
                                {v === null ? "–" : `${arrow(v, 5)}${signed(v)}`}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-2 text-xs text-[#475569]">Median week-on-week change per category. The small number is how many products the category has.</p>
              </section>

              {/* Movers */}
              <section className="rounded-2xl border border-[#BAE6FD] bg-white p-5 lg:col-span-5" aria-labelledby="movers">
                <h2 id="movers" className="text-sm font-semibold uppercase tracking-wide text-[#0F766E]">Score moves since the previous update</h2>
                {!pulse.previousDay || pulse.moversUp.length + pulse.moversDown.length === 0 ? (
                  <p className="mt-3 text-sm text-[#475569]">No score changes to show yet.</p>
                ) : (
                  <>
                    <ul className="mt-3 space-y-1.5">
                      {pulse.moversUp.map((m, i) => <MoverRow key={`u${i}`} m={m} max={moverMax} />)}
                    </ul>
                    <ul className="mt-3 space-y-1.5">
                      {pulse.moversDown.map((m, i) => <MoverRow key={`d${i}`} m={m} max={moverMax} />)}
                    </ul>
                    <p className="mt-3 text-xs leading-relaxed text-[#475569]">
                      Viral Score points, {longDate(pulse.previousDay)} to {longDate(pulse.day)}. {pulse.movedTenPlus} of {pulse.tracked} products moved 10 points or more.
                      {pulse.lockedMovers > 0 ? ` ${pulse.lockedMovers} names above are shown only in the full ranking.` : ""}
                    </p>
                  </>
                )}
                <Link href="/login?mode=signup" className="mt-4 inline-block rounded-md bg-[#0F766E] px-4 py-2 text-sm font-semibold text-white">
                  See all {pulse.tracked} products: start 7-day free trial
                </Link>
              </section>

              {/* Average score + return hook */}
              <section className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] p-5 lg:col-span-12" aria-labelledby="average">
                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <h2 id="average" className="text-sm font-semibold uppercase tracking-wide text-[#0F766E]">Average Viral Score</h2>
                    <p className="mt-2 text-3xl font-bold text-[#0F172A]">{pulse.averageScore}<span className="text-lg font-semibold text-[#475569]"> / 100</span></p>
                    {pulse.averageSeries.length >= 7 ? (
                      <div className="mt-2 max-w-xs"><Sparkline series={pulse.averageSeries} /></div>
                    ) : (
                      <p className="mt-2 text-sm text-[#475569]">
                        Building history: day {pulse.historyDays}. A trend line appears here once there are 7 days
                        {pulse.averageSeries.length > 1 ? ` (so far: ${pulse.averageSeries.map((p) => p.value).join(", ")}).` : "."}
                      </p>
                    )}
                  </div>
                  {pulse.yesterdayLeader && (
                    <div>
                      <h2 className="text-sm font-semibold uppercase tracking-wide text-[#0F766E]">Where did the previous leader go?</h2>
                      <p className="mt-2 text-sm leading-relaxed text-[#0F172A]">
                        <span className="font-semibold">{pulse.yesterdayLeader.name}</span> had the highest score on {longDate(pulse.previousDay!)}.{" "}
                        {pulse.yesterdayLeader.todayRank <= 3
                          ? `Today it is at position ${pulse.yesterdayLeader.todayRank}.`
                          : "Today it is outside the top 3."}
                      </p>
                      <p className="mt-2 text-sm text-[#475569]">Next update: tomorrow morning, UK time.</p>
                    </div>
                  )}
                </div>
              </section>
            </div>

            <p className="mt-6 text-xs leading-relaxed text-[#475569]">
              Viral Radar scores and week-on-week changes are our own calculations for {pulse.tracked} hand-picked products, based on UK search
              interest (Data source:{" "}
              <a href="https://trends.google.com/trends/" className="underline" rel="noopener noreferrer">Google Trends</a>), new-video counts
              from YouTube (<a href="https://www.youtube.com/t/terms" className="underline" rel="noopener noreferrer">YouTube Terms of Service</a>)
              and Wikipedia page views. They indicate online interest, not sales, and are not endorsed by these sources.{" "}
              <Link href="/about" className="underline">How the score works</Link>.
            </p>
          </>
        )}

        <div className="mt-10">
          <NewsletterSignup source="weekly" />
        </div>
      </div>
    </main>
  );
}
