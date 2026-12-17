import Link from "next/link";
import { getPulse, stamp } from "./lib/pulse";

// Compact strip under the homepage hero: one sentence from today's data and a
// link to the full pulse. Renders nothing if the data is unavailable.
export default async function PulseTeaser() {
  const pulse = await getPulse();
  if (!pulse) return null;
  const counted = pulse.tracked - pulse.mood.noData;
  const total = Math.max(1, pulse.mood.rising + pulse.mood.flat + pulse.mood.falling);
  return (
    <section className="pb-6" aria-labelledby="pulse-teaser">
      <div className="mx-auto max-w-6xl rounded-2xl border border-[#BAE6FD] bg-[#F0F9FF] p-5 sm:flex sm:items-center sm:justify-between sm:gap-6">
        <div className="min-w-0 flex-1">
          <h2 id="pulse-teaser" className="text-xs font-semibold uppercase tracking-wide text-[#0F766E]">Today&apos;s UK Product Pulse</h2>
          <p className="mt-1 text-lg font-semibold text-[#0F172A]">
            {pulse.mood.rising} of {counted} tracked products are rising in UK search interest this week.
          </p>
          <div className="mt-3 flex h-2.5 w-full max-w-md overflow-hidden rounded-full" aria-hidden="true">
            <div style={{ width: `${(pulse.mood.falling / total) * 100}%`, backgroundColor: "#FCA5A5" }} />
            <div style={{ width: `${(pulse.mood.flat / total) * 100}%`, backgroundColor: "#CBD5E1" }} />
            <div style={{ width: `${(pulse.mood.rising / total) * 100}%`, backgroundColor: "#60A5FA" }} />
          </div>
          <p className="mt-2 text-xs text-[#475569]">Updated {stamp(pulse)}. Interest signals, not sales figures.</p>
        </div>
        <Link href="/uk-product-pulse" className="mt-4 inline-block shrink-0 rounded-full border border-[#0F766E] bg-white px-5 py-2.5 text-sm font-semibold text-[#0F766E] sm:mt-0">
          See today&apos;s pulse
        </Link>
      </div>
    </section>
  );
}
