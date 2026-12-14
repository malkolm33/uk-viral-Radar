// The Viral Score, in one place. It is built ONLY from measured signals,
// each one a week-on-week change (the last 7 days against the 7 before):
//   - UK search interest (Google Trends)                weight 0.5
//   - new YouTube videos                                weight 0.3
//   - Wikipedia page views                              weight 0.2
// Each change counts between -100 and +100, so one freak number cannot carry
// the score. A signal with no data counts as 0 (no change) - never guessed.
//
// A flat week starts at 25. Growth lifts the score, a fall lowers it, and a
// crowded eBay UK takes up to 15 points off:
//   score = 25 + 0.75 * momentum - 0.6 * competitionPenalty   (kept in 0..100)
//
// Until 14 Dec 2026 the score also added two hand-typed numbers per product
// ("social growth" and "sales signal"). They were estimates, not data, and
// have been removed.
//
// The score is calculated once a day by .github/scripts/update-product-data.mjs,
// which carries this same formula - change both together. The site itself
// only displays the stored score.
export function competitionPenalty(ebayListingCount: number | null | undefined): number {
  // No eBay figure (the lookup failed) = a middle penalty, never the lowest.
  if (typeof ebayListingCount !== "number") return 15;
  const n = ebayListingCount;
  if (n > 5000) return 25;
  if (n > 1000) return 15;
  if (n > 100) return 8;
  return 3;
}

function part(growth: number | null | undefined): number {
  if (typeof growth !== "number" || isNaN(growth)) return 0;
  return Math.max(-100, Math.min(100, growth));
}

export function calculateViralScore(signals: {
  searchGrowth: number | null | undefined;
  youtubeGrowth: number | null | undefined;
  wikiGrowth: number | null | undefined;
  ebayListingCount: number | null | undefined;
}): number {
  const momentum =
    0.5 * part(signals.searchGrowth) +
    0.3 * part(signals.youtubeGrowth) +
    0.2 * part(signals.wikiGrowth);
  const raw = 25 + 0.75 * momentum - 0.6 * competitionPenalty(signals.ebayListingCount);
  return Math.max(0, Math.min(100, Math.round(raw)));
}
