import { createAdminClient } from "./supabase-admin";

// Data for the "UK Product Pulse" (/uk-product-pulse and the homepage teaser).
// Everything here is an AGGREGATE of the daily figures (shares, medians,
// day-on-day score changes), rebuilt from the database on every revalidation,
// so the section keeps itself up to date with no manual work.
//
// Rules this file keeps:
// - Search, YouTube and Wikipedia signals and the Viral Score only. No
//   marketplace listing data and no competition level in this section.
// - Never a list of names sorted by today's score: today's full ranking is the
//   paid product. Movers show points moved, and products ranked 4-10 today
//   have their names hidden.
// - Medians, not averages, and a display cap, because small bases make
//   week-on-week percentages jump.
export const GROWTH_CAP = 200;
const FLAT_BAND = 5; // within +/-5% counts as flat

export type SignalKey = "search" | "youtube" | "wiki";

export type PulseSignal = { key: SignalKey; label: string; median: number | null; previousMedian: number | null; counted: number };
export type PulseCategory = { name: string; products: number; search: number | null; youtube: number | null; wiki: number | null };
export type PulseMover = { label: string; category: string; change: number; locked: boolean };

export type Pulse = {
  day: string; // ISO date of the newest snapshot
  previousDay: string | null;
  updatedAt: string | null; // ISO time of the last data run
  tracked: number;
  historyDays: number;
  mood: { rising: number; flat: number; falling: number; noData: number; previousRising: number | null };
  signals: PulseSignal[];
  leading: SignalKey | null;
  categories: PulseCategory[];
  moversUp: PulseMover[];
  moversDown: PulseMover[];
  movedTenPlus: number; // products that moved 10+ points since the previous day
  lockedMovers: number;
  yesterdayLeader: { name: string; todayRank: number } | null;
  averageScore: number;
  averageSeries: { day: string; value: number }[]; // oldest first
  summary: string;
};

type Row = {
  product_name: string;
  day: string;
  viral_score: number | null;
  search_growth: number | null;
  youtube_growth: number | null;
  wiki_growth: number | null;
};

const num = (v: unknown): number | null => {
  if (v === null || v === undefined) return null;
  const n = typeof v === "number" ? v : Number(v);
  return isNaN(n) ? null : n;
};

function median(values: (number | null)[]): number | null {
  const list = values.filter((v): v is number => v !== null).sort((a, b) => a - b);
  if (list.length === 0) return null;
  const mid = Math.floor(list.length / 2);
  return list.length % 2 ? list[mid] : (list[mid - 1] + list[mid]) / 2;
}

const ranked = (rows: Row[]) =>
  [...rows].sort((a, b) => (b.viral_score ?? 0) - (a.viral_score ?? 0) || a.product_name.localeCompare(b.product_name));

const SIGNAL_LABEL: Record<SignalKey, string> = { search: "UK searches", youtube: "New YouTube videos", wiki: "Wikipedia views" };
const pick = (row: Row, key: SignalKey) => num(key === "search" ? row.search_growth : key === "youtube" ? row.youtube_growth : row.wiki_growth);

export function signed(value: number | null, unit = "%"): string {
  if (value === null) return "no data";
  const rounded = Math.round(value);
  if (unit === "%" && Math.abs(rounded) > GROWTH_CAP) return `${rounded > 0 ? "+" : "-"}${GROWTH_CAP}%+`;
  return `${rounded > 0 ? "+" : ""}${rounded}${unit}`;
}

export async function getPulse(): Promise<Pulse | null> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
  try {
    const supabase = createAdminClient();
    const { data: history, error } = await supabase
      .from("score_history")
      .select("product_name, day, viral_score, search_growth, youtube_growth, wiki_growth")
      .order("day", { ascending: false })
      .limit(1000);
    if (error || !history || history.length === 0) return null;

    const byDay = new Map<string, Row[]>();
    for (const row of history as Row[]) {
      const list = byDay.get(row.day) ?? [];
      list.push(row);
      byDay.set(row.day, list);
    }
    // Newest first. A day needs 10+ scored products, so a half-written
    // snapshot is never shown.
    const days = [...byDay.keys()].filter((d) => (byDay.get(d)?.length ?? 0) >= 10).sort().reverse();
    if (days.length === 0) return null;

    const day = days[0];
    const previousDay = days[1] ?? null;
    const today = ranked(byDay.get(day)!);
    const before = previousDay ? ranked(byDay.get(previousDay)!) : [];

    const { data: products } = await supabase.from("products").select("name, category, last_updated");
    const category = new Map((products ?? []).map((p) => [String(p.name), p.category ? String(p.category) : "Other"]));
    const stamps = (products ?? []).map((p) => (p.last_updated ? Date.parse(String(p.last_updated)) : NaN)).filter((t) => !isNaN(t));
    const updatedAt = stamps.length ? new Date(Math.max(...stamps)).toISOString() : null;

    // Market mood: how many tracked products have rising UK search interest.
    const moodOf = (rows: Row[]) => {
      let rising = 0, flat = 0, falling = 0, noData = 0;
      for (const row of rows) {
        const g = num(row.search_growth);
        if (g === null) noData += 1;
        else if (g > FLAT_BAND) rising += 1;
        else if (g < -FLAT_BAND) falling += 1;
        else flat += 1;
      }
      return { rising, flat, falling, noData };
    };
    const moodNow = moodOf(today);
    const mood = { ...moodNow, previousRising: previousDay ? moodOf(before).rising : null };

    const keys: SignalKey[] = ["search", "youtube", "wiki"];
    const signals: PulseSignal[] = keys.map((key) => ({
      key,
      label: SIGNAL_LABEL[key],
      median: median(today.map((row) => pick(row, key))),
      previousMedian: previousDay ? median(before.map((row) => pick(row, key))) : null,
      counted: today.filter((row) => pick(row, key) !== null).length,
    }));
    const withMedian = signals.filter((s) => s.median !== null);
    const leading = withMedian.length ? [...withMedian].sort((a, b) => (b.median ?? 0) - (a.median ?? 0))[0].key : null;

    const groups = new Map<string, Row[]>();
    for (const row of today) {
      const name = category.get(row.product_name) ?? "Other";
      groups.set(name, [...(groups.get(name) ?? []), row]);
    }
    const categories: PulseCategory[] = [...groups.entries()]
      .map(([name, rows]) => ({
        name,
        products: rows.length,
        search: median(rows.map((r) => pick(r, "search"))),
        youtube: median(rows.map((r) => pick(r, "youtube"))),
        wiki: median(rows.map((r) => pick(r, "wiki"))),
      }))
      .sort((a, b) => b.products - a.products || a.name.localeCompare(b.name));

    // Movers: points moved since the previous snapshot. Ranks 1-3 are free to
    // see anyway; ranks 4-10 keep their names hidden.
    const rankToday = new Map(today.map((row, i) => [row.product_name, i + 1]));
    const scoreBefore = new Map(before.map((row) => [row.product_name, row.viral_score ?? 0]));
    const changes = today
      .filter((row) => scoreBefore.has(row.product_name))
      .map((row) => {
        const rank = rankToday.get(row.product_name) ?? 99;
        const locked = rank >= 4 && rank <= 10;
        const cat = category.get(row.product_name) ?? "Other";
        return { label: locked ? `${cat} product` : row.product_name, category: cat, change: (row.viral_score ?? 0) - (scoreBefore.get(row.product_name) ?? 0), locked };
      });
    const moversUp = changes.filter((c) => c.change > 0).sort((a, b) => b.change - a.change).slice(0, 5);
    const moversDown = changes.filter((c) => c.change < 0).sort((a, b) => a.change - b.change).slice(0, 5);
    const movedTenPlus = changes.filter((c) => Math.abs(c.change) >= 10).length;
    const lockedMovers = [...moversUp, ...moversDown].filter((c) => c.locked).length;

    const yesterdayLeader = before.length
      ? { name: before[0].product_name, todayRank: rankToday.get(before[0].product_name) ?? 99 }
      : null;

    const average = (rows: Row[]) => Math.round(rows.reduce((sum, r) => sum + (r.viral_score ?? 0), 0) / rows.length);
    const averageSeries = [...days].reverse().map((d) => ({ day: d, value: average(byDay.get(d)!) }));

    // Plain-text summary built only from the numbers above (no invented causes).
    const parts: string[] = [];
    const counted = today.length - mood.noData;
    parts.push(`UK search interest is rising for ${mood.rising} of the ${counted} tracked products with search data this week, falling for ${mood.falling} and roughly flat for ${mood.flat}.`);
    if (mood.previousRising !== null && mood.previousRising !== mood.rising) {
      const diff = mood.rising - mood.previousRising;
      parts.push(`That is ${Math.abs(diff)} ${diff > 0 ? "more" : "fewer"} rising than the day before.`);
    }
    const lead = signals.find((s) => s.key === leading);
    if (lead && lead.median !== null) {
      const name = lead.key === "search" ? "UK searches" : lead.key === "youtube" ? "new YouTube videos" : "Wikipedia views";
      if (lead.median > 0) parts.push(`The strongest of the three signals is ${name}, with a median week-on-week change of ${signed(lead.median)} across the watchlist.`);
      else parts.push(`None of the three signals has a positive median this week; the least weak is ${name} at ${signed(lead.median)}.`);
    }
    const searchCats = categories.filter((c) => c.search !== null && c.products >= 2);
    if (searchCats.length >= 2) {
      const top = [...searchCats].sort((a, b) => (b.search ?? 0) - (a.search ?? 0));
      parts.push(`By category, ${top[0].name} has the strongest median search change (${signed(top[0].search)}) and ${top[top.length - 1].name} the weakest (${signed(top[top.length - 1].search)}).`);
    }
    if (previousDay) {
      if (moversUp.length && !moversUp[0].locked) parts.push(`The biggest score rise since the previous update is ${moversUp[0].label}, up ${moversUp[0].change} points.`);
      else if (moversUp.length) parts.push(`The biggest score rise since the previous update is ${moversUp[0].change} points.`);
      else parts.push("No product's score rose since the previous update.");
    }

    return {
      day, previousDay, updatedAt, tracked: today.length, historyDays: days.length,
      mood, signals, leading, categories, moversUp, moversDown, movedTenPlus, lockedMovers,
      yesterdayLeader, averageScore: average(today), averageSeries, summary: parts.join(" "),
    };
  } catch {
    return null;
  }
}

export function longDate(iso: string): string {
  return new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

// "17 December 2026, 08:12" in UK time, from the data job's own timestamp.
export function stamp(pulse: Pulse): string {
  if (!pulse.updatedAt) return longDate(pulse.day);
  const d = new Date(pulse.updatedAt);
  const date = d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" });
  const time = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Europe/London" });
  return `${date}, ${time} UK time`;
}
