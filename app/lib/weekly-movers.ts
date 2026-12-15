import { createAdminClient } from "./supabase-admin";

// Data for /uk-rising-products: ONE page that is rewritten in place each week
// (it replaced a new blog post every week). It reads the "score_history"
// table, which keeps one unchangeable copy of every day's scores.
//
// The page shows Monday's snapshot, so it changes once a week - today's full
// ranking stays on /dashboard for Pro and trial accounts.
//
// Like the homepage preview, only growth figures, the score and a
// LOW/MEDIUM/HIGH competition level are passed on - no raw marketplace
// listing counts (see robots.ts).
export type Mover = {
  rank: number;
  name: string;
  category: string;
  score: number;
  band: string;
  searchGrowth: number | null;
  youtubeGrowth: number | null;
  wikiGrowth: number | null;
  competition: string;
  previousScore: number | null;
  previousRank: number | null;
};

export type PastWeek = { day: string; top: { name: string; score: number }[] };

export type WeeklyMovers = {
  day: string; // ISO date of the snapshot (a Monday)
  previousDay: string | null;
  tracked: number; // how many products were scored that day
  movers: Mover[];
  past: PastWeek[];
};

export const WEEKLY_TOP = 12;

export function scoreBand(score: number): string {
  if (score >= 75) return "Breakout";
  if (score >= 50) return "Rising";
  if (score >= 25) return "Early signs";
  return "Quiet this week";
}

function competitionLevel(ebay: number | null, etsy: number | null): string {
  const total = (ebay ?? 0) + (etsy ?? 0);
  if (!ebay && !etsy) return "";
  if (total < 2000) return "Low";
  if (total < 20000) return "Medium";
  return "High";
}

// The last `count` Mondays (UTC), newest first, as ISO dates.
function recentMondays(count: number): string[] {
  const now = new Date();
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const back = (d.getUTCDay() + 6) % 7; // days since Monday
  d.setUTCDate(d.getUTCDate() - back);
  const out: string[] = [];
  for (let i = 0; i < count; i += 1) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() - 7);
  }
  return out;
}

type HistoryRow = {
  product_name: string;
  day: string;
  viral_score: number | null;
  search_growth: number | null;
  youtube_growth: number | null;
  wiki_growth: number | null;
};

const num = (v: unknown): number | null => (typeof v === "number" && !isNaN(v) ? v : v === null || v === undefined ? null : isNaN(Number(v)) ? null : Number(v));

function ranked(rows: HistoryRow[]): HistoryRow[] {
  return [...rows].sort((a, b) => (b.viral_score ?? 0) - (a.viral_score ?? 0) || a.product_name.localeCompare(b.product_name));
}

export async function getWeeklyMovers(): Promise<WeeklyMovers | null> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
  try {
    const supabase = createAdminClient();
    const mondays = recentMondays(9);
    const { data: history, error } = await supabase
      .from("score_history")
      .select("product_name, day, viral_score, search_growth, youtube_growth, wiki_growth")
      .in("day", mondays)
      .limit(1000);
    if (error || !history || history.length === 0) return null;

    const byDay = new Map<string, HistoryRow[]>();
    for (const row of history as HistoryRow[]) {
      const list = byDay.get(row.day) ?? [];
      list.push(row);
      byDay.set(row.day, list);
    }
    // Weeks with data, newest first. A Monday needs at least 10 scored
    // products to count, so a half-finished snapshot is never shown.
    const days = mondays.filter((d) => (byDay.get(d)?.length ?? 0) >= 10);
    if (days.length === 0) return null;

    const day = days[0];
    const previousDay = days[1] ?? null;
    const current = ranked(byDay.get(day)!);
    const previous = previousDay ? ranked(byDay.get(previousDay)!) : [];
    const previousByName = new Map(previous.map((row, i) => [row.product_name, { score: row.viral_score ?? 0, rank: i + 1 }]));

    const { data: products } = await supabase.from("products").select("name, category, ebay_listing_count, etsy_listing_count");
    const info = new Map((products ?? []).map((p) => [String(p.name), p]));

    const movers: Mover[] = current.slice(0, WEEKLY_TOP).map((row, i) => {
      const p = info.get(row.product_name);
      const before = previousByName.get(row.product_name);
      const score = row.viral_score ?? 0;
      return {
        rank: i + 1,
        name: row.product_name,
        category: p?.category ? String(p.category) : "",
        score,
        band: scoreBand(score),
        searchGrowth: num(row.search_growth),
        youtubeGrowth: num(row.youtube_growth),
        wikiGrowth: num(row.wiki_growth),
        competition: p ? competitionLevel(num(p.ebay_listing_count), num(p.etsy_listing_count)) : "",
        previousScore: before ? before.score : null,
        previousRank: before ? before.rank : null,
      };
    });

    const past: PastWeek[] = days.slice(1).map((d) => ({
      day: d,
      top: ranked(byDay.get(d)!).slice(0, 3).map((row) => ({ name: row.product_name, score: row.viral_score ?? 0 })),
    }));

    return { day, previousDay, tracked: current.length, movers, past };
  } catch {
    return null;
  }
}
