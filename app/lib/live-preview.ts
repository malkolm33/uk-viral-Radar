import { createAdminClient } from "./supabase-admin";

// The three highest-scoring products right now, for the homepage preview card.
// Read from the same "products" table the dashboard uses, with a client that
// does not touch cookies so the homepage can stay cached and be rebuilt once
// an hour.
//
// Only search growth, YouTube growth, the score and a LOW/MEDIUM/HIGH
// competition level are passed on - no raw marketplace listing counts, which
// stay on /dashboard (see robots.ts).
export type PreviewProduct = {
  rank: number;
  name: string;
  score: number;
  searchGrowth: number | null;
  youtubeGrowth: number | null;
  competition: string;
};

export type LivePreview = { products: PreviewProduct[]; updatedAt: string };

function competitionLevel(ebay: number | null, etsy: number | null): string {
  const total = (ebay ?? 0) + (etsy ?? 0);
  if (!ebay && !etsy) return "";
  if (total < 2000) return "Low";
  if (total < 20000) return "Medium";
  return "High";
}

export async function getLivePreview(): Promise<LivePreview | null> {
  // Server only (the homepage is a Server Component): uses the service role so
  // the "products" table does not need to be readable with the public key.
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from("products")
      .select("name, viral_score, search_growth, youtube_growth, ebay_listing_count, etsy_listing_count, last_updated")
      .not("viral_score", "is", null)
      .not("last_updated", "is", null)
      .order("viral_score", { ascending: false })
      .order("name", { ascending: true })
      .limit(3);
    if (error || !data || data.length < 3) return null;
    const times = data.map((p) => new Date(p.last_updated as string).getTime()).filter((t) => !isNaN(t));
    if (times.length === 0) return null;
    const oldest = Math.min(...times);
    // Never present week-old numbers as current.
    if (Date.now() - oldest > 3 * 24 * 60 * 60 * 1000) return null;
    return {
      updatedAt: new Date(oldest).toISOString(),
      products: data.map((p, i) => ({
        rank: i + 1,
        name: String(p.name),
        score: Number(p.viral_score) || 0,
        searchGrowth: typeof p.search_growth === "number" ? p.search_growth : null,
        youtubeGrowth: typeof p.youtube_growth === "number" ? p.youtube_growth : null,
        competition: competitionLevel(p.ebay_listing_count as number | null, p.etsy_listing_count as number | null),
      })),
    };
  } catch {
    return null;
  }
}
