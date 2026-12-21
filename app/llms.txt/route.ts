import { getVisiblePosts } from "../lib/blog-posts";
import { SITE_URL, SITE_NAME, OFFICIAL_PROFILES } from "../lib/site";

// llms.txt (https://llmstxt.org) - a plain-text summary of the site for AI
// assistants and answer engines (ChatGPT, Perplexity, Gemini, Claude...).
// Generated from the same data as the blog, so new posts appear automatically.
// Refreshed at most once an hour, like the blog pages.
export const revalidate = 3600;

export function GET() {
  const posts = [...getVisiblePosts()].sort((a, b) => b.date.localeCompare(a.date));

  const lines = [
    `# ${SITE_NAME}`,
    "",
    "> UK Viral Radar is a UK-focused product trend tracker for dropshippers and e-commerce sellers. It keeps a hand-picked watchlist of about 40 products and gives each a daily Viral Score built from three measured growth signals: UK search interest (Google Trends), new YouTube videos and Wikipedia page views. eBay UK and Etsy listing counts show how crowded each product is. It has no sales figures or TikTok data.",
    "",
    "Key facts:",
    "- Market: UK-focused (UK Google search and eBay UK; Wikipedia views and Etsy listing counts are global).",
    "- Data is refreshed automatically every day.",
    "- Pricing: Free plan shows the top 3 products; Pro is £9.99/month for the full ranked list. New accounts can try Pro free for 7 days with no card details; nothing is charged when the trial ends. Payments via Stripe or PayPal.",
    "- A free weekly email with the week's UK movers is available from the home page and blog.",
    "- Audience: UK dropshippers, eBay and Etsy sellers and small e-commerce brands looking for rising products before they saturate.",
    "",
    "## Main pages",
    `- [Home](${SITE_URL}/): What UK Viral Radar is, how the Viral Score works, pricing and FAQ`,
    `- [Rankings](${SITE_URL}/dashboard): The watchlist ranked by today's Viral Score (refreshed daily)`,
    `- [Fastest rising UK products this week](${SITE_URL}/uk-rising-products): The 12 products with the strongest UK momentum, from Monday's snapshot; one page, updated every week`,
    `- [UK Product Pulse](${SITE_URL}/uk-product-pulse): Daily visual summary for the watchlist: how many products are rising in UK search interest, median change per signal and per category, and score moves since the previous day`,
    `- [Compare](${SITE_URL}/compare): How UK Viral Radar compares with other trend research tools on price and UK coverage`,
    `- [Is my product saturated? (free checker)](${SITE_URL}/tools/saturation-checker): Live eBay UK and Etsy listing counts and seller spread for any product`,
    `- [eBay UK vs Etsy UK fee calculator](${SITE_URL}/tools/fee-calculator): Every 2026 eBay UK and Etsy UK seller fee side by side, with profit per sale`,
    `- [Free profit margin calculator](${SITE_URL}/tools/profit-calculator): Work out margin before listing a product`,
    `- [Free tools](${SITE_URL}/tools): The three free tools on one page: saturation checker, fee calculator and profit margin calculator`,
    `- [Blog](${SITE_URL}/blog): Guides for UK online sellers on finding products and selling on eBay UK and Etsy UK`,
    `- [About and methodology](${SITE_URL}/about): What UK Viral Radar is, its data sources and how the daily Viral Score works`,
    `- [Contact](${SITE_URL}/contact): Questions, feedback and support (info@ukviralradar.com)`,
    "",
    "## Blog",
    ...posts.map((p) => `- [${p.title}](${SITE_URL}/blog/${p.slug}): ${p.excerpt.replace(/\s+/g, " ").trim()}`),
    "",
    "## Optional",
    `- [Privacy Policy](${SITE_URL}/privacy)`,
    `- [Terms of Service](${SITE_URL}/terms)`,
    ...OFFICIAL_PROFILES.map((url) => `- [Official profile](${url})`),
    "",
  ];

  return new Response(lines.join("\n"), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
