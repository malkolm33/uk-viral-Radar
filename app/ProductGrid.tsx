"use client";

import { useState } from "react";
import Image from "next/image";
import UpgradeButton from "./UpgradeButton";
import TrialButton from "./TrialButton";

const CATEGORIES = ["All", "Home", "Electronics", "Fitness", "Beauty", "Kitchen"];

const CATEGORY_CONTENT: Record<string, { title: string; text: string }> = {
  All: {
    title: "UK Product Watchlist, Refreshed Daily",
    text: "UK Viral Radar tracks a hand-picked watchlist of products and re-scores each one every day from UK search growth, growth in new YouTube videos and Wikipedia page views, with eBay UK and Etsy listing counts to show how crowded each product is. UK search interest and eBay UK listings are UK data; Wikipedia views and Etsy counts are worldwide. A score describes momentum in the current week only - it is not a sales forecast.",
  },
  Home: {
    title: "Home & Living Watchlist",
    text: "Home and living products on the watchlist. Check the listing counts on each card to see how crowded a product already is before you source it.",
  },
  Electronics: {
    title: "Electronics & Accessories Watchlist",
    text: "Phone accessories, smart-home devices and small gadgets on the watchlist. Compare search growth with the number of eBay UK listings before deciding. Electrical items sold in the UK must meet UK product safety requirements.",
  },
  Fitness: {
    title: "Fitness & Wellbeing Watchlist",
    text: "Home fitness and wellbeing products on the watchlist. If you list health-related items, check the product safety rules that apply and avoid medical claims in your listings.",
  },
  Beauty: {
    title: "Beauty & Personal Care Watchlist",
    text: "Beauty and personal-care products on the watchlist. Cosmetics sold in the UK have their own safety and labelling rules, so check them before you list.",
  },
  Kitchen: {
    title: "Kitchen Watchlist",
    text: "Kitchen gadgets and small appliances on the watchlist. Electrical items must meet UK product safety requirements; check the listing counts on each card to see how crowded a product is.",
  },
};

function PinterestIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="#E60023" className="h-3 w-3 shrink-0" aria-hidden="true">
      <path d="M12.017 0C5.396 0 .029 5.367.029 11.987c0 5.079 3.158 9.417 7.618 11.162-.105-.949-.199-2.403.041-3.439.219-.937 1.406-5.957 1.406-5.957s-.359-.72-.359-1.781c0-1.663.967-2.911 2.168-2.911 1.024 0 1.518.769 1.518 1.688 0 1.029-.653 2.567-.992 3.992-.285 1.193.6 2.165 1.775 2.165 2.128 0 3.768-2.245 3.768-5.487 0-2.861-2.063-4.869-5.008-4.869-3.41 0-5.409 2.562-5.409 5.199 0 1.033.394 2.143.885 2.741.097.118.112.222.083.343-.09.375-.293 1.199-.334 1.363-.053.225-.172.271-.402.165-1.495-.69-2.433-2.878-2.433-4.646 0-3.776 2.748-7.252 7.92-7.252 4.158 0 7.392 2.967 7.392 6.923 0 4.135-2.607 7.462-6.233 7.462-1.211 0-2.363-.63-2.751-1.379l-.748 2.858c-.271 1.043-1.002 2.35-1.492 3.146 1.124.345 2.317.535 3.554.535 6.62 0 11.99-5.366 11.99-11.988C23.983 5.367 18.617 0 12.017 0z" />
    </svg>
  );
}

function TikTokIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="#000000" className="h-3 w-3 shrink-0" aria-hidden="true">
      <path d="M16.6 5.82c-1.005-.985-1.57-2.326-1.57-3.82h-3.14v13.87c0 1.548-1.26 2.808-2.81 2.808a2.81 2.81 0 0 1-2.81-2.81c0-1.548 1.26-2.807 2.81-2.807.31 0 .604.05.884.14V9.9a6.02 6.02 0 0 0-.884-.066 5.95 5.95 0 0 0-5.95 5.95A5.95 5.95 0 0 0 9.08 21.73a5.95 5.95 0 0 0 5.95-5.95V9.03a8.29 8.29 0 0 0 4.85 1.55V7.44c-1.14 0-2.19-.34-3.28-1.62z" />
    </svg>
  );
}

function UKFlag() {
  return (
    <svg viewBox="0 0 60 30" className="h-4 w-6 rounded-sm shadow-sm">
      <clipPath id="uk-flag-clip"><path d="M0,0 v30 h60 v-30 z" /></clipPath>
      <g clipPath="url(#uk-flag-clip)">
        <path d="M0,0 v30 h60 v-30 z" fill="#012169" />
        <path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" strokeWidth="6" />
        <path d="M0,0 L60,30 M60,0 L0,30" stroke="#C8102E" strokeWidth="2" />
        <path d="M30,0 v30 M0,15 h60" stroke="#fff" strokeWidth="10" />
        <path d="M30,0 v30 M0,15 h60" stroke="#C8102E" strokeWidth="6" />
      </g>
    </svg>
  );
}

function Sparkline({ points, color }: { points: number[]; color: string }) {
  if (!points || points.length < 2) return <div className="h-8 w-full" />;
  const max = Math.max(...points);
  const min = Math.min(...points);
  const range = max - min || 1;
  const width = 100;
  const height = 28;
  const step = width / (points.length - 1);
  const coords = points.map((p, i) => {
    const x = i * step;
    const y = height - ((p - min) / range) * height;
    return `${x},${y}`;
  });
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-8 w-full" preserveAspectRatio="none">
      <polyline points={coords.join(" ")} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// Labels describe momentum in the current week only - not sales and not
// quality. Same bands as the homepage preview and the About page.
function getStatusLabel(score: number) {
  if (score >= 75) return { label: "Breakout", color: "text-green-400" };
  if (score >= 50) return { label: "Rising", color: "text-blue-400" };
  if (score >= 25) return { label: "Early signs", color: "text-yellow-400" };
  return { label: "Quiet this week", color: "text-gray-500" };
}

// Velocity is the average of the three growth signals (search, YouTube, Wikipedia) -
// it answers "how fast is this accelerating right now", separately from the Viral
// Score, which answers "how good does this product look overall".
function getVelocity(searchGrowth: number | null, youtubeGrowth: number | null, wikiGrowth: number | null) {
  // Average only the signals we actually have - a missing source ("no data")
  // must not drag the average towards zero.
  const known = [searchGrowth, youtubeGrowth, wikiGrowth].filter((v): v is number => typeof v === "number");
  const averageGrowth = known.length ? known.reduce((a, b) => a + b, 0) / known.length : 0;
  if (averageGrowth > 50) {
    return { label: "Accelerating", emoji: "🚀", color: "#16A34A", averageGrowth };
  }
  if (averageGrowth >= 15) {
    return { label: "Rising", emoji: "📈", color: "#2563EB", averageGrowth };
  }
  if (averageGrowth >= 0) {
    return { label: "Stable", emoji: "➡️", color: "#64748B", averageGrowth };
  }
  return { label: "Cooling", emoji: "📉", color: "#D97706", averageGrowth };
}

function ProductImage({ src, fallbackSrc, alt }: { src: string; fallbackSrc: string; alt: string }) {
  const [currentSrc, setCurrentSrc] = useState(src);
  const [loaded, setLoaded] = useState(false);

  return (
    <>
      {!loaded && <div className="absolute inset-0 animate-pulse bg-[#E4E7EC]" />}
      <Image
        src={currentSrc}
        alt={alt}
        fill
        sizes="(max-width: 640px) 50vw, 240px"
        className={`object-contain p-3 transition-opacity duration-300 ${
          loaded ? "opacity-100" : "opacity-0"
        }`}
        onLoad={() => setLoaded(true)}
        onError={() => {
          if (currentSrc !== fallbackSrc) {
            setCurrentSrc(fallbackSrc);
            setLoaded(false);
          } else {
            setLoaded(true);
          }
        }}
      />
    </>
  );
}

// "—" for a source that returned no data, instead of a misleading 0 / -100%.
function pct(v: number | null | undefined) {
  if (typeof v !== "number") return "—";
  return `${v > 0 ? "+" : ""}${v}%`;
}
function num(v: number | null | undefined) {
  return typeof v === "number" ? v.toLocaleString("en-GB") : "—";
}
function growthClass(v: number | null | undefined) {
  if (typeof v !== "number") return "text-[#94A3B8]";
  return v < 0 ? "text-[#DC2626]" : "text-[#16A34A]";
}

function LockedCard({ product, isLoggedIn, email, canStartTrial }: { product: any; isLoggedIn: boolean; email?: string; canStartTrial: boolean }) {
  return (
    <div className="relative overflow-hidden rounded-lg border border-[#E4E7EC] bg-white">
      <div className="relative h-36 w-full bg-[#F1F5F9]">
        <div className="absolute left-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-medium text-[#64748B] shadow-sm">#{product.rank}</div>
      </div>
      <div className="space-y-2 p-4">
        <div className="h-3 w-2/3 rounded bg-[#E4E7EC]" />
        <div className="h-3 w-1/3 rounded bg-[#E4E7EC]" />
        <div className="h-3 w-1/2 rounded bg-[#E4E7EC]" />
        <div className="h-3 w-2/3 rounded bg-[#E4E7EC]" />
        <div className="h-3 w-1/2 rounded bg-[#E4E7EC]" />
      </div>
      <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-white/70 px-4 text-center backdrop-blur-sm">
        <div className="rounded-full bg-[#0F172A] px-3 py-1.5 text-xs font-medium text-white">Pro</div>
        <p className="text-xs font-medium text-[#0F172A]">
          #{product.rank}{product.category ? ` · ${product.category}` : ""} · name shown on Pro
        </p>
        {/* A real band and competition level for this hidden product, so the card is not an empty promise. */}
        <p className="flex flex-wrap justify-center gap-1.5 text-[11px]">
          {product.band && (
            <span className="rounded-full bg-[#F1F5F9] px-2 py-0.5 font-medium text-[#334155]">{product.band}</span>
          )}
          {product.competition && product.competition !== "—" && (
            <span className="rounded-full bg-[#F1F5F9] px-2 py-0.5 font-medium text-[#334155]">{product.competition} competition</span>
          )}
        </p>
        {isLoggedIn && email ? (
          canStartTrial ? <TrialButton /> : <UpgradeButton email={email} />
        ) : (
          <>
            <a href="/login?mode=signup" className="rounded-md bg-[#2563EB] px-4 py-2 text-sm font-medium text-white">Start 7-day free trial</a>
            <p className="text-[11px] text-[#64748B]">
              No card needed · <a href="/login" className="underline">Log in</a>
            </p>
          </>
        )}
      </div>
    </div>
  );
}

export default function ProductGrid({ products, isLoggedIn, email, canStartTrial = false }: { products: any[]; isLoggedIn: boolean; email?: string; canStartTrial?: boolean }) {
  const [selectedCategory, setSelectedCategory] = useState("All");

  const filteredProducts =
    selectedCategory === "All" ? products : products.filter((p) => p.category === selectedCategory);

  const categoryContent = CATEGORY_CONTENT[selectedCategory] || CATEGORY_CONTENT.All;

  return (
    <>
      <div className="mb-6 flex flex-wrap gap-2">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCategory(cat)}
            className={`rounded-full px-4 py-1.5 text-xs font-medium transition-colors ${
              selectedCategory === cat
                ? "bg-[#0F172A] text-white"
                : "border border-[#E4E7EC] bg-white text-[#64748B] hover:text-[#0F172A]"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="mb-6 flex flex-col gap-5 rounded-lg border border-[#E4E7EC] bg-[#F7F8FA] p-5 sm:flex-row sm:items-center sm:p-6">
        <div>
          <h2 className="text-lg font-semibold text-[#0F172A]">{categoryContent.title}</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#64748B]">{categoryContent.text}</p>
        </div>
      </div>

      <div className="mb-6 flex items-start gap-2 rounded-md border border-[#E4E7EC] bg-white px-4 py-3 text-xs leading-relaxed text-[#64748B]">
        <span className="shrink-0">💡</span>
        <p>
          <span className="font-semibold text-[#0F172A]">How to read the Viral Score:</span>{" "}
          It is built only from measured data: week-on-week UK search growth counts most, then the change in YouTube videos and Wikipedia views. A flat week starts at 25; growth lifts the score, a fall lowers it, and a crowded eBay UK takes points off.{" "}
          Labels describe momentum in the current week only, not sales:{" "}
          <span className="font-medium text-[#0F172A]">Breakout</span> (75+), <span className="font-medium text-[#0F172A]">Rising</span> (50-74),{" "}
          <span className="font-medium text-[#0F172A]">Early signs</span> (25-49) and <span className="font-medium text-[#0F172A]">Quiet this week</span> (below 25).{" "}
          The second badge is <span className="font-medium text-[#0F172A]">Velocity</span> - the average growth across search, YouTube and Wikipedia: 🚀 Accelerating, 📈 Rising, ➡️ Stable, or 📉 Cooling.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filteredProducts.map((product: any) => {
          if (product.locked) {
            return <LockedCard key={`locked-${product.rank}`} product={product} isLoggedIn={isLoggedIn} email={email} canStartTrial={canStartTrial} />;
          }
          const status = getStatusLabel(product.score);
          const velocity = getVelocity(product.searchGrowth, product.youtubeGrowth, product.wikiGrowth);
          const barColor = product.score >= 50 ? "#15803D" : product.score >= 25 ? "#B45309" : "#64748B";
          return (
            <div key={`p-${product.rank}`} className="relative overflow-hidden rounded-lg border border-[#E4E7EC] bg-white">
              <div className="relative h-36 w-full bg-[#F1F5F9]">
                <ProductImage
                  key={product.ebayImageUrl || product.imageQuery}
                  src={product.ebayImageUrl || `https://picsum.photos/seed/${encodeURIComponent(product.imageQuery)}/400/300`}
                  fallbackSrc={`https://picsum.photos/seed/${encodeURIComponent(product.imageQuery)}/400/300`}
                  alt={product.name}
                />
                <div className="absolute right-2 top-2 flex items-center gap-1 rounded-full bg-white/90 px-2 py-1 shadow-sm">
                  <UKFlag />
                  <span className="text-[10px] font-medium text-[#0F172A]">UK</span>
                </div>
                <div className="absolute left-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-medium text-[#64748B] shadow-sm">#{product.rank}</div>
              </div>
              <div className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-[#0F172A]">{product.name}</h2>
                  {product.category && (
                    <span className="shrink-0 rounded-full bg-[#F7F8FA] px-2 py-0.5 text-[10px] font-medium text-[#64748B]">
                      {product.category}
                    </span>
                  )}
                </div>
                <div className="mt-2 flex items-end justify-between">
                  <div>
                    <span className="text-xl font-bold" style={{ color: barColor }}>{product.score}</span>
                    <span className="text-xs text-[#64748B]"> /100</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-full px-2 py-0.5 text-xs font-medium" style={{ color: barColor, backgroundColor: `${barColor}1A` }}>{status.label}</span>
                    <span className="rounded-full px-2 py-0.5 text-xs font-medium" style={{ color: velocity.color, backgroundColor: `${velocity.color}1A` }}>{velocity.emoji} {velocity.label}</span>
                  </div>
                </div>
                <div className="mt-3">
                  <Sparkline points={product.searchPoints} color={barColor} />
                </div>
                <div className="mt-3 space-y-1.5 border-t border-[#E4E7EC] pt-3 text-xs text-[#64748B]">
                  <div className="flex justify-between">
                    <span>Search growth</span>
                    <span className={growthClass(product.searchGrowth)}>{pct(product.searchGrowth)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Wikipedia interest</span>
                    <span className={growthClass(product.wikiGrowth)}>{pct(product.wikiGrowth)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>eBay UK listings (daily)</span>
                    <span className="text-[#0F172A]">{num(product.ebayListingCount)}</span>
                  </div>
                  {product.searchKeyword && (
                    <div className="flex flex-col items-end">
                      <a
                        href={`https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=GB&q=${encodeURIComponent(product.searchKeyword)}&media_type=all`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] text-[#2563EB] underline decoration-[#2563EB]/40 underline-offset-2 hover:text-[#0F172A] hover:decoration-[#0F172A]/40"
                      >
                        Check Facebook ads for this product →
                      </a>
                      <p className="text-right text-[10px] italic text-[#94A3B8]">
                        Tip: Look for ads running 14+ days with high engagement - that signals real demand.
                      </p>
                    </div>
                  )}
                  {product.searchKeyword && (
                    <div className="flex justify-end">
                      <a
                        href={`https://www.google.com/search?q=${encodeURIComponent(`site:myshopify.com "${product.searchKeyword}"`)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] text-[#2563EB] underline decoration-[#2563EB]/40 underline-offset-2 hover:text-[#0F172A] hover:decoration-[#0F172A]/40"
                      >
                        See who&apos;s selling this on Shopify →
                      </a>
                    </div>
                  )}
                  {product.searchKeyword && (
                    <div className="flex justify-end">
                      <a
                        href={`https://trends.pinterest.com/?q=${encodeURIComponent(product.searchKeyword)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group inline-flex items-center gap-1 text-[11px] text-[#2563EB] hover:text-[#0F172A]"
                      >
                        <PinterestIcon />
                        <span className="underline decoration-[#2563EB]/40 underline-offset-2 group-hover:decoration-[#0F172A]/40">
                          Check Pinterest Trends →
                        </span>
                      </a>
                    </div>
                  )}
                  {product.searchKeyword && (
                    <div className="flex justify-end">
                      <a
                        href={`https://ads.tiktok.com/business/creativecenter/inspiration/topads/pc/en?region=GB&keyword=${encodeURIComponent(product.searchKeyword)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group inline-flex items-center gap-1 text-[11px] text-[#2563EB] hover:text-[#0F172A]"
                      >
                        <TikTokIcon />
                        <span className="underline decoration-[#2563EB]/40 underline-offset-2 group-hover:decoration-[#0F172A]/40">
                          Check TikTok Creative Center →
                                                </span>
                      </a>
                    </div>
                  )}
                  {product.searchKeyword && (   
                    <div className="flex justify-end">
                      <a
                        href={`https://www.aliexpress.com/wholesale?SearchText=${encodeURIComponent(product.searchKeyword)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] text-[#2563EB] underline decoration-[#2563EB]/40 underline-offset-2 hover:text-[#0F172A] hover:decoration-[#0F172A]/40"
                      >
                        Find suppliers on AliExpress →
                      </a>
                    </div>
                  )}
                                    {product.ebayUniqueSellerCount > 0 && (
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        Different sellers (top 20 eBay listings)
                      </span>
                      <span className="text-[#0F172A]">{product.ebayUniqueSellerCount}/20</span>
                    </div>
                  )}
                  {product.ebayAvgPrice ? (
                    <div className="flex justify-between">
                      <span>Avg. price</span>
                      <span className="text-[#0F172A]">£{product.ebayAvgPrice.toFixed(2)}</span>
                    </div>
                  ) : (
                    <div className="flex justify-between">
                      <span>eBay prices</span>
                      <a
                        href={`https://www.ebay.co.uk/sch/i.html?_nkw=${encodeURIComponent(product.searchKeyword ?? product.name)}`}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        className="font-semibold text-[#0D9488] hover:underline"
                      >
                        Check live ↗
                      </a>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span>Etsy listings (daily)</span>
                    <span className="text-[#0F172A]">{num(product.etsyListingCount)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>New YouTube videos (7d, est.)</span>
                    <span className="text-[#0F172A]">{num(product.youtubeVideoCount)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>YouTube growth</span>
                    <span className={growthClass(product.youtubeGrowth)}>{pct(product.youtubeGrowth)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Competition</span>
                    <span className="text-[#0F172A]">{product.competition}</span>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {filteredProducts.length === 0 && (
        <p className="py-10 text-center text-sm text-[#64748B]">No products in this category yet.</p>
      )}
    </>
  );
}
