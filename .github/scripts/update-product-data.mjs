// Fetches fresh Google Trends, Wikipedia, eBay, Etsy and YouTube data for
// every product in the Supabase "products" table and writes the results
// into the cached columns: search_growth, wiki_growth, ebay_listing_count,
// ebay_avg_price, etsy_listing_count, youtube_video_count, youtube_growth,
// viral_score and last_updated. It then writes a simple, rule-based "Daily
// Insight" sentence for the day's top product into the "daily_insights"
// table (see writeDailyInsight below) - no AI, just if/else.
//
// This runs once a day via .github/workflows/update-product-data.yml instead
// of app/dashboard/page.tsx calling all five APIs live on every page view.
// That used to be slow for visitors and burned through the free API quotas
// fast - YouTube's daily unit quota especially.
//
// The data-fetching and scoring logic below is intentionally kept identical
// to app/dashboard/page.tsx, so the cached numbers match what that page's
// live fallback path would compute if the cache were ever missing or stale.
//
// Unlike publish-scheduled-posts.mjs, this script does NOT touch git - it
// writes straight to Supabase with the service role key, so there is
// nothing for the workflow to commit or push.

import { createClient } from "@supabase/supabase-js";
import googleTrends from "google-trends-api";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY - add them as repository secrets."
  );
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey);

const YOUTUBE_MAX_PRODUCTS = 45;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function getYouTubeData(keyword) {
  try {
    const apiKey = process.env.YOUTUBE_API_KEY;
    if (!apiKey) return { videoCount: null, growth: null };
    // Newly uploaded videos take a day or two to show up in YouTube's search
    // index, which made "this week" look smaller than "last week" for almost
    // every product. Both windows therefore end 2 days ago: days 2-9 are
    // compared with days 9-16.
    const DAY = 24 * 60 * 60 * 1000;
    const recentEnd = new Date(Date.now() - 2 * DAY).toISOString();
    const sevenDaysAgo = new Date(Date.now() - 9 * DAY).toISOString();
    const recentUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&q=${encodeURIComponent(keyword)}&type=video&regionCode=GB&publishedAfter=${sevenDaysAgo}&publishedBefore=${recentEnd}&maxResults=1&key=${apiKey}`;
    const recentResponse = await fetch(recentUrl);
    if (!recentResponse.ok) {
      console.warn(`YouTube API ${recentResponse.status} for "${keyword}" - stored as no data`);
      return { videoCount: null, growth: null };
    }
    const recentData = await recentResponse.json();
    const recentCount = recentData.pageInfo?.totalResults || 0;
    const fourteenDaysAgo = new Date(Date.now() - 16 * DAY).toISOString();
    const previousUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&q=${encodeURIComponent(keyword)}&type=video&regionCode=GB&publishedAfter=${fourteenDaysAgo}&publishedBefore=${sevenDaysAgo}&maxResults=1&key=${apiKey}`;
    const previousResponse = await fetch(previousUrl);
    const previousData = previousResponse.ok
      ? await previousResponse.json()
      : { pageInfo: { totalResults: 0 } };
    const previousCount = previousData.pageInfo?.totalResults || 0;
    // With fewer than 5 videos in the earlier week a percentage is meaningless
    // (1 -> 3 videos would read "+200%"), so growth is stored as "no data".
    const growth =
      previousCount < 5 ? null : Math.round(((recentCount - previousCount) / previousCount) * 100);
    return { videoCount: recentCount, growth };
  } catch (error) {
    return { videoCount: null, growth: null };
  }
}

// eBay image URLs usually end in a size segment like /s-l225.jpg or /s-l500.jpg.
// Swapping it for a larger size (s-l1600) gives a noticeably sharper image for
// the same listing. Kept identical to app/dashboard/page.tsx's helper of the
// same name so the cached image matches what the live fallback would show.
function upgradeEbayImageResolution(url) {
  if (!url) return null;
  return url.replace(/\/s-l\d+\./, "/s-l1600.");
}

async function getEbayCompetitionData(keyword) {
  try {
    const clientId = process.env.EBAY_CLIENT_ID;
    const clientSecret = process.env.EBAY_CLIENT_SECRET;
    if (!clientId || !clientSecret) return { listingCount: null, avgPrice: null, imageUrl: null, uniqueSellerCount: 0 };
    const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
    const tokenResponse = await fetch("https://api.ebay.com/identity/v1/oauth2/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Basic ${credentials}`,
      },
      body: "grant_type=client_credentials&scope=https://api.ebay.com/oauth/api_scope",
    });
    if (!tokenResponse.ok) return { listingCount: null, avgPrice: null, imageUrl: null, uniqueSellerCount: 0 };
    const tokenData = await tokenResponse.json();
    const accessToken = tokenData.access_token;
    const searchResponse = await fetch(
      `https://api.ebay.com/buy/browse/v1/item_summary/search?q=${encodeURIComponent(keyword)}&limit=20`,
      { headers: { Authorization: `Bearer ${accessToken}`, "X-EBAY-C-MARKETPLACE-ID": "EBAY_GB" } }
    );
    if (!searchResponse.ok) return { listingCount: null, avgPrice: null, imageUrl: null, uniqueSellerCount: 0 };
    const searchData = await searchResponse.json();
    const items = searchData.itemSummaries || [];
    const listingCount = searchData.total || items.length;
    const prices = items
      .map((item) => parseFloat(item.price?.value))
      .filter((p) => !isNaN(p));
    const avgPrice = prices.length > 0 ? prices.reduce((a, b) => a + b, 0) / prices.length : null;
    const rawImageUrl = items[0]?.image?.imageUrl || items[0]?.thumbnailImages?.[0]?.imageUrl || null;
    const imageUrl = upgradeEbayImageResolution(rawImageUrl);
    const sellerUsernames = items.map((item) => item.seller?.username).filter(Boolean);
    const uniqueSellerCount = new Set(sellerUsernames).size;
    return { listingCount, avgPrice, imageUrl, uniqueSellerCount };
  } catch (error) {
    return { listingCount: null, avgPrice: null, imageUrl: null, uniqueSellerCount: 0 };
  }
}

async function getEtsyData(keyword) {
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

// Wikipedia page-view growth across the week: the average of the last three
// days against the average of the first three (single days are too noisy).
// Returns null ("no data") when there is no article title or the lookup fails.
async function getWikipediaViews(articleTitle) {
  try {
    if (!articleTitle || !String(articleTitle).trim()) return null;
    const today = new Date();
    const weekAgo = new Date(Date.now() - 16 * 24 * 60 * 60 * 1000);
    const formatDate = (d) =>
      `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
    const start = formatDate(weekAgo);
    const end = formatDate(today);
    const url = `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/all-agents/${encodeURIComponent(articleTitle)}/daily/${start}/${end}`;
    const response = await fetch(url);
    if (!response.ok) return null;
    const data = await response.json();
    const views = (data.items || []).map((item) => item.views).filter((v) => typeof v === "number");
    // Week on week: the last 7 days against the 7 days before, so weekdays
    // and weekends are compared like for like.
    if (views.length < 14) return null;
    const mean = (list) => list.reduce((sum, v) => sum + v, 0) / list.length;
    const last = mean(views.slice(-7));
    const first = mean(views.slice(-14, -7));
    if (!first) return null;
    return Math.round(((last - first) / first) * 100);
  } catch (error) {
    return null;
  }
}

// Same formula as app/lib/score.ts - change both together. Built only from
// measured signals; the old hand-typed "social growth" and "sales signal"
// numbers are no longer part of the score.
function part(growth) {
  if (typeof growth !== "number" || isNaN(growth)) return 0;
  return Math.max(-100, Math.min(100, growth));
}

// A flat week starts at 25. Growth lifts the score, a fall lowers it, and a
// crowded eBay UK takes up to 15 points off.
function calculateViralScore(signals) {
  const momentum =
    0.5 * part(signals.searchGrowth) +
    0.3 * part(signals.youtubeGrowth) +
    0.2 * part(signals.wikiGrowth);
  const raw = 25 + 0.75 * momentum - 0.6 * signals.competitionPenalty;
  return Math.max(0, Math.min(100, Math.round(raw)));
}

async function getSearchData(keyword) {
  try {
    // A 30-day request comes back as one point per day. The score uses week
    // on week: the last 7 complete days against the 7 days before. (The old
    // "last day vs first day of the week" comparison leaned negative for
    // almost every product, because the newest hours are still incomplete.)
    const results = await googleTrends.interestOverTime({
      keyword: keyword,
      geo: "GB",
      startTime: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
    });
    const data = JSON.parse(results);
    const timelineData = data.default.timelineData;
    if (!timelineData || timelineData.length === 0) return { growth: null };
    // Today's point is unfinished - leave it out.
    const complete = timelineData.filter((d) => !d.isPartial);
    const points = complete.map((d) => d.value[0]).filter((v) => typeof v === "number");
    // Anything other than daily points (too few, or an hourly series) cannot
    // be compared week on week - store "no data" rather than guess.
    if (points.length < 14 || points.length > 45) return { growth: null };
    const mean = (list) => list.reduce((sum, v) => sum + v, 0) / list.length;
    const lastValue = mean(points.slice(-7));
    const firstValue = mean(points.slice(-14, -7));
    // Next to no UK volume in either week means there is nothing to compare.
    if (firstValue < 1 || lastValue < 1) return { growth: null };
    const growth = Math.round(((lastValue - firstValue) / firstValue) * 100);
    return { growth };
  } catch (error) {
    return { growth: null };
  }
}

async function main() {
  const { data: products, error } = await supabase
    .from("products")
    .select("id, name, search_keyword, wiki_title, viral_score, last_updated");

  // Guard against a second run on the same day: one run uses most of the
  // YouTube daily quota, so a second one would store "no data" for YouTube.
  // If at least 80% of the products were updated in the last 20 hours, stop
  // here - unless the run was started with "force".
  if (!error && products && products.length > 0 && process.env.FORCE_RUN !== "true") {
    const cutoff = Date.now() - 20 * 60 * 60 * 1000;
    const fresh = products.filter((p) => p.last_updated && new Date(p.last_updated).getTime() > cutoff).length;
    if (fresh / products.length >= 0.8) {
      console.log(`Skipped: ${fresh} of ${products.length} products were already updated in the last 20 hours. Start the run with "force" to update anyway.`);
      return;
    }
  }

  if (error) {
    console.error("Failed to load products from Supabase:", error.message);
    process.exit(1);
  }

  if (!products || products.length === 0) {
    console.log("No products found - nothing to update.");
    return;
  }

  let updatedCount = 0;
  // Tracks the highest-scoring product seen this run, so we can build a
  // simple, rule-based "Daily Insight" sentence once every product has been
  // updated - no AI involved, just if/else over the same signals already
  // computed above.
  let topProduct = null;

  for (let idx = 0; idx < products.length; idx += 1) {
    const product = products[idx];

    try {
      const searchData = await getSearchData(product.search_keyword);
      const wikiGrowth = await getWikipediaViews(product.wiki_title);
      const ebayData = await getEbayCompetitionData(product.search_keyword);
      const etsyData = await getEtsyData(product.search_keyword);
      // Each product costs 2 YouTube search calls = 200 quota units; the free
      // daily quota is 10,000, so up to YOUTUBE_MAX_PRODUCTS (45) products get
      // a lookup. Past that the product is stored as "no data" (null), never 0.
      const youtubeData =
        idx < YOUTUBE_MAX_PRODUCTS ? await getYouTubeData(product.search_keyword) : { videoCount: null, growth: null };

      // No eBay figure (the lookup failed) = a middle penalty, never the lowest.
      const realCompetitionPenalty =
        typeof ebayData.listingCount !== "number"
          ? 15
          : ebayData.listingCount > 5000
            ? 25
            : ebayData.listingCount > 1000
              ? 15
              : ebayData.listingCount > 100
                ? 8
                : 3;

      const score = calculateViralScore({
        searchGrowth: searchData.growth,
        youtubeGrowth: youtubeData.growth,
        wikiGrowth,
        competitionPenalty: realCompetitionPenalty,
      });

      // Trend detection: most viral products naturally fade within a few
      // weeks, so we keep yesterday's score around (previous_viral_score)
      // and compare it to today's. A drop of more than 15 points flags the
      // product as "declining" so the admin page can warn it might be worth
      // replacing. A brand-new product with no prior score yet (viral_score
      // is null before its first run) has nothing to compare against, so it
      // starts out "stable" rather than being judged on a single data point.
      const previousScore = product.viral_score ?? null;
      const trendStatus =
        previousScore === null
          ? "stable"
          : score - previousScore < -15
            ? "declining"
            : score > previousScore
              ? "rising"
              : "stable";

      const { error: updateError } = await supabase
        .from("products")
        .update({
          search_growth: searchData.growth,
          wiki_growth: wikiGrowth,
          ebay_listing_count: ebayData.listingCount,
          // eBay price statistics need eBay's written permission (API licence s.8.1(d)); stored only when SHOW_EBAY_PRICES=true.
          ebay_avg_price: process.env.SHOW_EBAY_PRICES === "true" ? ebayData.avgPrice : null,
          ebay_image_url: ebayData.imageUrl,
          ebay_unique_seller_count: ebayData.uniqueSellerCount,
          etsy_listing_count: etsyData.listingCount,
          youtube_video_count: youtubeData.videoCount,
          youtube_growth: youtubeData.growth,
          viral_score: score,
          previous_viral_score: previousScore,
          trend_status: trendStatus,
          last_updated: new Date().toISOString(),
        })
        .eq("id", product.id);

      if (updateError) {
        console.error(`Failed to update "${product.name}":`, updateError.message);
        continue;
      }

      updatedCount += 1;
      console.log(`Updated "${product.name}" - score ${score} (${trendStatus})`);

      if (trendStatus === "declining") {
        console.warn(
          `Declining: "${product.name}" dropped from ${previousScore} to ${score} (-${previousScore - score} points).`
        );
      }

      // Ties are broken by name, the same rule the site uses, so the Daily
      // Insight never names a product the rankings page keeps locked.
      if (
        !topProduct ||
        score > topProduct.score ||
        (score === topProduct.score && String(product.name).localeCompare(String(topProduct.name)) < 0)
      ) {
        topProduct = {
          name: product.name,
          score,
          searchGrowth: searchData.growth,
          youtubeGrowth: youtubeData.growth,
          wikiGrowth,
        };
      }
    } catch (err) {
      console.error(`Unexpected error updating "${product.name}":`, err);
    }

    // Small delay between products so we don't fire requests at Google
    // Trends' unofficial API back-to-back, which tends to trigger rate
    // limiting when done too quickly.
    await sleep(1500);
  }

  console.log(`Done. Updated ${updatedCount}/${products.length} product(s).`);

  await writeDailyInsight(topProduct);
}

// Builds a simple, rule-based "Daily Insight" sentence from today's
// highest-scoring product - no AI, just if/else over the search/YouTube/
// Wikipedia growth signals already computed above - and saves it to the
// "daily_insights" table (one row per calendar day, upserted by date).
async function writeDailyInsight(topProduct) {
  if (!topProduct) {
    console.log("No product data available - skipping today's Daily Insight.");
    return;
  }

  const { name, score, searchGrowth, youtubeGrowth, wikiGrowth } = topProduct;

  const hasRisingSupportSignal = (youtubeGrowth ?? 0) > 0 || (wikiGrowth ?? 0) > 0;
  const search = searchGrowth ?? 0;

  // A strong UK search jump on its own (>= +50%) is a standout - the old rule
  // also required YouTube/Wikipedia growth, so it said "no standout risers"
  // on the same page that showed the #1 product at +170% and Accelerating.
  // "Standout" is only said when the score itself is at least "Rising" (50+).
  const insightText =
    score >= 50 && search > 0 && hasRisingSupportSignal
      ? `Today's standout is ${name} - UK search interest is up ${search}%, with YouTube or Wikipedia activity also rising. Viral Score: ${score}/100.`
      : score >= 50 && search >= 50
        ? `Today's standout is ${name} - UK search interest is up ${search}% this week. Viral Score: ${score}/100.`
        : `No breakout today. ${name} has the highest Viral Score on the watchlist at ${score}/100.`;

  // UTC calendar date, same convention publish-scheduled-posts.mjs uses -
  // avoids timezone edge cases between UK time and the UTC clock this
  // workflow runs on.
  const todayIso = new Date().toISOString().slice(0, 10);

  const { error } = await supabase
    .from("daily_insights")
    .upsert(
      { date: todayIso, insight_text: insightText, top_product_name: name },
      { onConflict: "date" }
    );

  if (error) {
    console.error("Failed to save today's Daily Insight:", error.message);
    return;
  }

  console.log(`Daily Insight (${todayIso}): ${insightText}`);
}

main();
