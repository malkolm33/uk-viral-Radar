const googleTrends = require("google-trends-api");
import { createClient } from "../lib/supabase-server";
import { createAdminClient } from "../lib/supabase-admin";
import { isProRow } from "../lib/paypal-pro";
import UpgradeButton from "../UpgradeButton";
import TrialButton from "../TrialButton";
import { getTrial } from "../lib/trial";
import { ManageSubscriptionButton, StripeSuccessNotice } from "../BillingControls";
import PayPalCaptureHandler from "../PayPalCaptureHandler";
import ProductGrid from "../ProductGrid";
import Link from "next/link";
import type { Metadata } from "next";
import { SHOW_EBAY_PRICES } from "../lib/flags";

export const metadata: Metadata = {
  alternates: { canonical: "/dashboard" },
  title: "Live Rankings - UK Viral Radar",
  description:
    "Live ranked list of trending UK products, scored using real-time Google Trends, Wikipedia, eBay, Etsy and YouTube data.",
  openGraph: {
    title: "Live Rankings - UK Viral Radar",
    description:
      "Live ranked list of trending UK products, scored using real-time Google Trends, Wikipedia, eBay, Etsy and YouTube data.",
    type: "website",
  },
};

// How long a cached row from the daily update-product-data.yml job is
// trusted before this page falls back to live API calls for that product.
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

// Free visitors and free accounts see the top FREE_COUNT products; the rest
// is Pro (£9.99/month). Locked rows are stripped HERE, on the server, so their
// data never reaches the browser - a CSS blur alone can be read in view-source.
const FREE_COUNT = 3;

// Competition from the live listing counts (eBay UK + Etsy), instead of a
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

async function getYouTubeData(keyword: string): Promise<{ videoCount: number | null; growth: number | null }> {
  try {
    const apiKey = process.env.YOUTUBE_API_KEY;
    if (!apiKey) return { videoCount: null, growth: null };
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const recentUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&q=${encodeURIComponent(keyword)}&type=video&regionCode=GB&publishedAfter=${sevenDaysAgo}&maxResults=1&key=${apiKey}`;
    const recentResponse = await fetch(recentUrl);
    if (!recentResponse.ok) return { videoCount: null, growth: null };
    const recentData = await recentResponse.json();
    const recentCount = recentData.pageInfo?.totalResults || 0;
    const fourteenDaysAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();
    const previousUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&q=${encodeURIComponent(keyword)}&type=video&regionCode=GB&publishedAfter=${fourteenDaysAgo}&publishedBefore=${sevenDaysAgo}&maxResults=1&key=${apiKey}`;
    const previousResponse = await fetch(previousUrl);
    const previousData = previousResponse.ok ? await previousResponse.json() : { pageInfo: { totalResults: 0 } };
    const previousCount = previousData.pageInfo?.totalResults || 0;
    const growth = previousCount === 0 ? (recentCount > 0 ? 100 : 0) : Math.round(((recentCount - previousCount) / previousCount) * 100);
    return { videoCount: recentCount, growth };
  } catch (error) {
    return { videoCount: null, growth: null };
  }
}

// eBay image URLs usually end in a size segment like /s-l225.jpg or /s-l500.jpg.
// Swapping it for a larger size (s-l1600) gives a noticeably sharper image for the same listing.
function upgradeEbayImageResolution(url: string | null): string | null {
  if (!url) return null;
  return url.replace(/\/s-l\d+\./, "/s-l1600.");
}

async function getEbayCompetitionData(keyword: string): Promise<{ listingCount: number; avgPrice: number | null; imageUrl: string | null; uniqueSellerCount: number }> {
  try {
    const clientId = process.env.EBAY_CLIENT_ID;
    const clientSecret = process.env.EBAY_CLIENT_SECRET;
    if (!clientId || !clientSecret) return { listingCount: 0, avgPrice: null, imageUrl: null, uniqueSellerCount: 0 };
    const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
    const tokenResponse = await fetch("https://api.ebay.com/identity/v1/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Authorization: `Basic ${credentials}` },
      body: "grant_type=client_credentials&scope=https://api.ebay.com/oauth/api_scope",
    });
    if (!tokenResponse.ok) return { listingCount: 0, avgPrice: null, imageUrl: null, uniqueSellerCount: 0 };
    const tokenData = await tokenResponse.json();
    const accessToken = tokenData.access_token;
    const searchResponse = await fetch(
      `https://api.ebay.com/buy/browse/v1/item_summary/search?q=${encodeURIComponent(keyword)}&limit=20`,
      { headers: { Authorization: `Bearer ${accessToken}`, "X-EBAY-C-MARKETPLACE-ID": "EBAY_GB" } }
    );
    if (!searchResponse.ok) return { listingCount: 0, avgPrice: null, imageUrl: null, uniqueSellerCount: 0 };
    const searchData = await searchResponse.json();
    const items = searchData.itemSummaries || [];
    const listingCount = searchData.total || items.length;
    const prices = items.map((item: any) => parseFloat(item.price?.value)).filter((p: number) => !isNaN(p));
    const avgPrice = prices.length > 0 ? prices.reduce((a: number, b: number) => a + b, 0) / prices.length : null;
    const rawImageUrl = items[0]?.image?.imageUrl || items[0]?.thumbnailImages?.[0]?.imageUrl || null;
    const imageUrl = upgradeEbayImageResolution(rawImageUrl);
    // Browse API item summaries don't include a sold-quantity field, so we use
    // the number of distinct sellers among the sampled listings as a proxy
    // for how spread out (vs. dominated by one seller) the competition is.
    const sellerUsernames = items.map((item: any) => item.seller?.username).filter((name: unknown): name is string => Boolean(name));
    const uniqueSellerCount = new Set(sellerUsernames).size;
    return { listingCount, avgPrice, imageUrl, uniqueSellerCount };
  } catch (error) {
    return { listingCount: 0, avgPrice: null, imageUrl: null, uniqueSellerCount: 0 };
  }
}

async function getEtsyData(keyword: string): Promise<{ listingCount: number }> {
  try {
    const apiKey = process.env.ETSY_API_KEY;
    if (!apiKey) return { listingCount: 0 };
    const url = `https://api.etsy.com/v3/application/listings/active?keywords=${encodeURIComponent(keyword)}&limit=1`;
    const response = await fetch(url, { headers: { "x-api-key": apiKey } });
    if (!response.ok) return { listingCount: 0 };
    const data = await response.json();
    return { listingCount: data.count || 0 };
  } catch (error) {
    return { listingCount: 0 };
  }
}

async function getWikipediaViews(articleTitle: string): Promise<number> {
  try {
    const today = new Date();
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const formatDate = (d: Date) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
    const start = formatDate(weekAgo);
    const end = formatDate(today);
    const url = `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/all-agents/${encodeURIComponent(articleTitle)}/daily/${start}/${end}`;
    const response = await fetch(url);
    if (!response.ok) return 0;
    const data = await response.json();
    const items = data.items;
    if (!items || items.length < 2) return 0;
    const firstViews = items[0].views;
    const lastViews = items[items.length - 1].views;
    if (firstViews === 0) return 0;
    const growth = ((lastViews - firstViews) / firstViews) * 100;
    return Math.round(growth);
  } catch (error) {
    return 0;
  }
}

function calculateViralScore(signals: { socialGrowth: number; searchGrowth: number; salesSignal: number; adGrowth: number; creatorGrowth: number; competitionPenalty: number; }) {
  const raw = 0.3 * signals.socialGrowth + 0.25 * signals.searchGrowth + 0.2 * signals.salesSignal + 0.15 * signals.adGrowth + 0.1 * signals.creatorGrowth - signals.competitionPenalty;
  return Math.max(0, Math.min(100, Math.round(raw)));
}

async function getSearchData(keyword: string): Promise<{ growth: number | null; points: number[] }> {
  try {
    const results = await googleTrends.interestOverTime({ keyword: keyword, geo: "GB", startTime: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) });
    const data = JSON.parse(results);
    const timelineData = data.default.timelineData;
    if (!timelineData || timelineData.length === 0) return { growth: null, points: [] };
    const points = timelineData.map((d: any) => d.value[0]);
    const firstValue = points[0];
    const lastValue = points[points.length - 1] === 0 && points.length > 1 ? points[points.length - 2] : points[points.length - 1];
    if (!firstValue || !lastValue) return { growth: null, points };
    const growth = Math.round(((lastValue - firstValue) / firstValue) * 100);
    return { growth, points };
  } catch (error) {
    return { growth: null, points: [] };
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

  const { data: dbProducts } = await supabase.from("products").select("*");

  const productsWithRealData = await Promise.all(
    (dbProducts || []).map(async (p: any, idx: number) => {
      const base = {
        name: p.name,
        searchKeyword: p.search_keyword,
        wikiTitle: p.wiki_title,
        imageQuery: p.image_query,
        category: p.category,
        competition: p.competition,
        socialGrowth: p.social_growth,
        salesSignal: p.sales_signal,
        adGrowth: p.ad_growth,
        creatorGrowth: p.creator_growth,
        competitionPenalty: p.competition_penalty,
      };

      // .github/workflows/update-product-data.yml refreshes every product
      // once a day and writes the result into these columns. As long as
      // that cache is under 24h old, read it directly instead of hitting
      // Google Trends, Wikipedia, eBay, Etsy and YouTube on every single
      // page view - those calls used to run live for every visitor, which
      // was slow and burned through the free API quotas (YouTube's daily
      // unit limit especially).
      const isFresh =
        p.last_updated && Date.now() - new Date(p.last_updated).getTime() < ONE_DAY_MS;

      if (isFresh) {
        return {
          ...base,
          searchGrowth: p.search_growth ?? null,
          searchPoints: [] as number[],
          wikiGrowth: p.wiki_growth ?? 0,
          ebayListingCount: p.ebay_listing_count ?? 0,
          ebayAvgPrice: SHOW_EBAY_PRICES ? (p.ebay_avg_price ?? null) : null,
          ebayImageUrl: p.ebay_image_url ?? null,
          ebayUniqueSellerCount: p.ebay_unique_seller_count ?? 0,
          etsyListingCount: p.etsy_listing_count ?? 0,
          youtubeVideoCount: p.youtube_video_count ?? null,
          youtubeGrowth: p.youtube_growth ?? null,
          score: p.viral_score ?? 0,
          lastUpdated: p.last_updated,
        };
      }

      // No cache yet, or it's more than 24h old (the daily job hasn't run
      // yet, or missed a run) - fall back to the original live lookups so
      // the dashboard still works correctly either way.
      const searchData = await getSearchData(base.searchKeyword);
      const wikiGrowth = await getWikipediaViews(base.wikiTitle);
      const ebayData = await getEbayCompetitionData(base.searchKeyword);
      const etsyData = await getEtsyData(base.searchKeyword);
      const youtubeData = idx < 1 ? await getYouTubeData(base.searchKeyword) : { videoCount: null as number | null, growth: null as number | null };
      const realCompetitionPenalty = ebayData.listingCount > 5000 ? 25 : ebayData.listingCount > 1000 ? 15 : ebayData.listingCount > 100 ? 8 : 3;
      const score = calculateViralScore({
        socialGrowth: base.socialGrowth,
        searchGrowth: Math.max(0, searchData.growth ?? 0),
        salesSignal: base.salesSignal,
        adGrowth: Math.max(0, youtubeData.growth ?? 0),
        creatorGrowth: Math.max(0, wikiGrowth),
        competitionPenalty: realCompetitionPenalty,
      });
      return {
        ...base,
        searchGrowth: searchData.growth,
        searchPoints: searchData.points,
        wikiGrowth,
        ebayListingCount: ebayData.listingCount,
        ebayAvgPrice: SHOW_EBAY_PRICES ? ebayData.avgPrice : null,
        ebayImageUrl: ebayData.imageUrl,
        ebayUniqueSellerCount: ebayData.uniqueSellerCount,
        etsyListingCount: etsyData.listingCount,
        youtubeVideoCount: youtubeData.videoCount,
        youtubeGrowth: youtubeData.growth,
        score,
        lastUpdated: new Date().toISOString(),
      };
    })
  );

  const ranked = productsWithRealData
    .sort((a: any, b: any) => b.score - a.score)
    .map((p: any, i: number) => ({
      ...p,
      rank: i + 1,
      competition: competitionLevel(p.ebayListingCount, p.etsyListingCount),
    }));
  // Only what a locked card needs to draw its placeholder - no name, image,
  // keyword or numbers.
  const products = ranked.map((p: any) =>
    isPro || p.rank <= FREE_COUNT
      ? p
      : { rank: p.rank, category: p.category, locked: true, lastUpdated: p.lastUpdated }
  );
  const validTimestamps = products
    .map((p: any) => p.lastUpdated)
    .filter(Boolean)
    .map((t: string) => new Date(t).getTime())
    .filter((t: number) => !isNaN(t));
  const oldestTimestamp = validTimestamps.length > 0 ? Math.min(...validTimestamps) : Date.now();
  const lastUpdated = new Date(oldestTimestamp).toLocaleString("en-GB", { timeZone: "Europe/London", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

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
            <p className="mt-1 text-sm text-[#64748B]">Ranked by Viral Score, using live Google Trends, Wikipedia, eBay, Etsy and YouTube data</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 rounded-full border border-[#E4E7EC] bg-white px-3 py-1.5 text-xs text-[#64748B]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" />
              Live - Updated {lastUpdated}
            </div>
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
      </div>
    </main>
  );
}
