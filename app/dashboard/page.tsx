import { createClient } from "../lib/supabase-server";
import { createAdminClient } from "../lib/supabase-admin";
import { notifyOwner } from "../lib/owner-notify";
import { isProRow } from "../lib/paypal-pro";
import UpgradeButton from "../UpgradeButton";
import TrialButton from "../TrialButton";
import { getTrial } from "../lib/trial";
import { ManageSubscriptionButton, StripeSuccessNotice } from "../BillingControls";
import PayPalCaptureHandler from "../PayPalCaptureHandler";
import ProductGrid from "../ProductGrid";
import FeedbackCard from "../FeedbackCard";
import Link from "next/link";
import type { Metadata } from "next";
import { SHOW_EBAY_PRICES } from "../lib/flags";

export const metadata: Metadata = {
  alternates: { canonical: "/dashboard" },
  title: "UK Product Rankings - UK Viral Radar",
  description:
    "The UK Viral Radar watchlist ranked by the latest Viral Score, from daily Google Trends, Wikipedia, eBay UK, Etsy and YouTube data.",
  openGraph: {
    title: "UK Product Rankings - UK Viral Radar",
    description:
      "The UK Viral Radar watchlist ranked by the latest Viral Score, from daily Google Trends, Wikipedia, eBay UK, Etsy and YouTube data.",
    type: "website",
  },
};

// Free visitors and free accounts see the top FREE_COUNT products; the rest
// is Pro (£9.99/month). Locked rows are stripped HERE, on the server, so their
// data never reaches the browser - a CSS blur alone can be read in view-source.
const FREE_COUNT = 3;

// Competition from the daily listing counts (eBay UK + Etsy), instead of a
// hand-typed column that could say LOW next to 150,000 listings.
function competitionLevel(ebay: number | null, etsy: number | null): string {
  const total = (ebay ?? 0) + (etsy ?? 0);
  if (!ebay && !etsy) return "—";
  if (total < 2000) return "LOW";
  if (total < 20000) return "MEDIUM";
  return "HIGH";
}

async function isProUser(email: string | undefined): Promise<boolean> {
  if (!email) return false;
  try {
    // Server-only read of the user's own row (profiles is RLS-protected; the
    // email comes from the verified Supabase session, not from the request).
    const { data, error } = await createAdminClient()
      .from("profiles")
      .select("is_subscribed, pro_until")
      .eq("email", email)
      .limit(1);
    if (error) {
      console.error("Pro check failed:", error.message);
      return false;
    }
    return isProRow(data?.[0]);
  } catch (err) {
    console.error("Pro check failed:", err);
    return false;
  }
}

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const isLoggedIn = !!user;
  // "isPaid" = a paying subscriber. "isPro" = can see the full list, which is
  // a paying subscriber OR an account inside its 7-day free trial.
  const isPaid = isLoggedIn && (await isProUser(user!.email));
  const trial = isLoggedIn && !isPaid ? await getTrial(user!.id) : { used: false, active: false, endsAt: null, daysLeft: 0 };
  const isPro = isPaid || trial.active;
  const canStartTrial = isLoggedIn && !isPaid && !trial.used;

  // One row per account per day ("opened the rankings page"), so the weekly
  // audit can tell whether trial and paying accounts actually come back.
  if (isLoggedIn) {
    try {
      // First visit of a newly created account: tell the owner once. Only for
      // accounts made in the last 3 days, so older accounts returning for the
      // first time since this record began are not reported as new.
      const createdAt = user!.created_at ? Date.parse(user!.created_at) : 0;
      if (createdAt && Date.now() - createdAt < 3 * 24 * 60 * 60 * 1000) {
        const { count } = await createAdminClient()
          .from("account_events")
          .select("user_id", { count: "exact", head: true })
          .eq("user_id", user!.id);
        if (count === 0) {
          await notifyOwner("New account", ["A new account was created and opened the rankings page for the first time.", "See the account list in Supabase (Authentication > Users)."]);
        }
      }
      const { error: usageError } = await createAdminClient()
        .from("account_events")
        .upsert([{ user_id: user!.id, event: "dashboard_viewed", day: new Date().toISOString().slice(0, 10) }], { onConflict: "user_id,event,day", ignoreDuplicates: true });
      if (usageError) console.error("Usage record failed:", usageError.message);
    } catch (err) {
      console.error("Usage record failed:", err);
    }
  }

  // Read on the server with the service role, so the "products" table does
  // not have to be readable by the public key. Scores come from the daily job
  // (.github/workflows/update-product-data.yml); this page never calls Google
  // Trends, eBay, Etsy or YouTube itself. A product that has not been scored
  // yet is left out until its first daily update.
  const { data: dbProducts, error: productsError } = await createAdminClient()
    .from("products")
    .select("name, search_keyword, image_query, category, search_growth, wiki_growth, ebay_listing_count, ebay_avg_price, ebay_image_url, ebay_unique_seller_count, etsy_listing_count, youtube_video_count, youtube_growth, viral_score, last_updated")
    .not("last_updated", "is", null);
  if (productsError) console.error("Could not load products:", productsError.message);

  const productsWithRealData = (dbProducts || []).map((p: any) => ({
    name: p.name,
    searchKeyword: p.search_keyword,
    imageQuery: p.image_query,
    category: p.category,
    searchGrowth: p.search_growth ?? null,
    searchPoints: [] as number[],
    wikiGrowth: p.wiki_growth ?? null,
    ebayListingCount: p.ebay_listing_count ?? null,
    ebayAvgPrice: SHOW_EBAY_PRICES ? (p.ebay_avg_price ?? null) : null,
    ebayImageUrl: p.ebay_image_url ?? null,
    ebayUniqueSellerCount: p.ebay_unique_seller_count ?? 0,
    etsyListingCount: p.etsy_listing_count ?? 0,
    youtubeVideoCount: p.youtube_video_count ?? null,
    youtubeGrowth: p.youtube_growth ?? null,
    score: p.viral_score ?? 0,
    lastUpdated: p.last_updated,
  }));

  const ranked = productsWithRealData
    // Ties (several products can score 0 in a quiet week) are broken by name,
    // the same rule the homepage preview and the daily job use.
    .sort((a: any, b: any) => b.score - a.score || String(a.name).localeCompare(String(b.name)))
    .map((p: any, i: number) => ({
      ...p,
      rank: i + 1,
      competition: competitionLevel(p.ebayListingCount, p.etsyListingCount),
    }));
  // Locked rows are cut down HERE, on the server: no name, image or keyword
  // ever reaches the browser for them.
  const products = ranked.map((p: any) =>
    isPro || p.rank <= FREE_COUNT
      ? p
      : {
          // A locked card shows that there is a real product here and how it is
          // doing - but never its name, image or keyword.
          rank: p.rank,
          category: p.category,
          locked: true,
          // Only a band and a level - not the exact figures, which could be
          // matched against our public blog posts to work out the name.
          band: p.score >= 75 ? "Breakout" : p.score >= 50 ? "Rising" : p.score >= 25 ? "Early signs" : "Quiet this week",
          competition: p.competition,
        }
  );
  // One page-level stamp, taken from the full list before locked rows are cut
  // down. If the daily job has not run for over 36 hours the label says so
  // instead of claiming the data is fresh.
  const validTimestamps = ranked
    .map((p: any) => new Date(p.lastUpdated).getTime())
    .filter((t: number) => !isNaN(t));
  const oldestTimestamp = validTimestamps.length > 0 ? Math.min(...validTimestamps) : null;
  const isStale = oldestTimestamp !== null && Date.now() - oldestTimestamp > 36 * 60 * 60 * 1000;
  const lastUpdated = oldestTimestamp === null
    ? null
    : new Date(oldestTimestamp).toLocaleString("en-GB", { timeZone: "Europe/London", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

  // Today's rule-based "Daily Insight", written once a day by
  // .github/scripts/update-product-data.mjs into the daily_insights table.
  // Same UTC-calendar-date convention that script uses, so this looks up
  // the exact row it wrote today. Uses limit(1) instead of maybeSingle() so
  // an unexpected duplicate row for the same date can't make this throw -
  // and the error is logged instead of silently swallowed, so a real
  // problem (e.g. Row Level Security blocking the read) shows up in the
  // Vercel function logs instead of just quietly not rendering anything.
  const todayIso = new Date().toISOString().slice(0, 10);
  const { data: dailyInsightRows, error: dailyInsightError } = await supabase
    .from("daily_insights")
    .select("insight_text")
    .eq("date", todayIso)
    .order("created_at", { ascending: false })
    .limit(1);

  if (dailyInsightError) {
    console.error("Failed to load today's Daily Insight:", dailyInsightError.message);
  }

  const dailyInsight = dailyInsightRows?.[0] ?? null;

  return (
    <main className="min-h-screen bg-[#F7F8FA] px-6 py-10 sm:px-10">
      <PayPalCaptureHandler />
      <div className="mx-auto max-w-6xl">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-[#0F172A]"><Link href="/" className="hover:opacity-80">UK Viral Product <span className="text-[#16A34A]">Radar</span></Link></h1>
            <p className="mt-1 text-sm text-[#64748B]">Ranked by Viral Score, from daily Google Trends, Wikipedia, eBay UK, Etsy and YouTube data</p>
          </div>
          <div className="flex items-center gap-3">
            {lastUpdated && (
              <div className="flex items-center gap-1.5 rounded-full border border-[#E4E7EC] bg-white px-3 py-1.5 text-xs text-[#64748B]">
                <span className={`h-1.5 w-1.5 rounded-full ${isStale ? "bg-[#D97706]" : "bg-[#15803D]"}`} />
                {isStale ? `Data from ${lastUpdated} - update delayed` : `Updated ${lastUpdated}`}
              </div>
            )}
            {isLoggedIn ? (
              <div className="flex items-center gap-2 text-xs text-[#64748B]">
                <span className="hidden sm:inline">{user!.email}</span>
                {isPaid ? (
                  <>
                    <span className="rounded-full bg-[#16A34A]/10 px-3 py-1.5 font-medium text-[#16A34A]">Pro</span>
                    <ManageSubscriptionButton />
                  </>
                ) : (
                  <>
                    {trial.active && (
                      <span className="rounded-full bg-[#2563EB]/10 px-3 py-1.5 font-medium text-[#1D4ED8]">
                        Free trial · {trial.daysLeft} {trial.daysLeft === 1 ? "day" : "days"} left
                      </span>
                    )}
                    {canStartTrial && <TrialButton compact />}
                    <UpgradeButton email={user!.email!} />
                  </>
                )}
                <a href="/logout" className="rounded-full border border-[#E4E7EC] bg-white px-3 py-1.5 font-medium text-[#0F172A]">Log out</a>
              </div>
            ) : (
              <a href="/login" className="rounded-full bg-[#0F172A] px-3 py-1.5 text-xs font-medium text-white">Log in</a>
            )}
          </div>
        </header>

        {isLoggedIn && <StripeSuccessNotice isPro={isPaid} />}

        {trial.active && (
          <div role="status" className="mb-6 rounded-lg border-2 border-[#2563EB]/40 bg-[#EFF6FF] p-4 text-sm text-[#0F172A]">
            You are on the 7-day free trial: the full list is unlocked until{" "}
            {new Date(trial.endsAt!).toLocaleDateString("en-GB", { timeZone: "Europe/London", day: "numeric", month: "long" })}. No card was taken
            and nothing will be charged. After that your account goes back to the free top 3 unless you choose Pro
            (£9.99/month).
          </div>
        )}
        {isLoggedIn && !isPaid && trial.used && !trial.active && (
          <div role="status" className="mb-6 rounded-lg border-2 border-[#14B8A6] bg-[#F0FDFA] p-4 text-sm text-[#0F172A]">
            Your 7-day free trial has ended and nothing was charged. The top 3 stay free. To keep the full list,
            use the Upgrade button (£9.99/month, cancel any time).
          </div>
        )}

        {dailyInsight?.insight_text && (
          <div className="mb-6 flex items-start gap-3 rounded-lg border border-[#16A34A]/30 bg-[#16A34A]/5 p-4 sm:p-5">
            <span className="mt-0.5 shrink-0 text-lg">💡</span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[#16A34A]">Daily Insight</p>
              <p className="mt-1 text-sm leading-relaxed text-[#0F172A]">{dailyInsight.insight_text}</p>
            </div>
          </div>
        )}

        <ProductGrid products={products} isLoggedIn={isLoggedIn} email={user?.email ?? undefined} canStartTrial={canStartTrial} />

        {isLoggedIn && (
          <div className="mt-10">
            <FeedbackCard
              page="/dashboard"
              question="Is the daily ranking useful to you?"
              prompt="What do you sell, and what would make this more useful for you?"
            />
          </div>
        )}
      </div>
    </main>
  );
}
