import type { MetadataRoute } from "next";
import { getVisiblePosts } from "./lib/blog-posts";

// TODO: replace with your real production domain once it's live,
// either by setting NEXT_PUBLIC_SITE_URL or editing the fallback below.
const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://ukviralradar.com";

export default function sitemap(): MetadataRoute.Sitemap {
  const routes: { path: string; changeFrequency: "daily" | "weekly" | "monthly"; priority: number }[] = [
    { path: "", changeFrequency: "monthly", priority: 1 },
    { path: "/dashboard", changeFrequency: "daily", priority: 0.9 },
    { path: "/uk-rising-products", changeFrequency: "weekly", priority: 0.9 },
    { path: "/uk-product-pulse", changeFrequency: "daily", priority: 0.8 },
    { path: "/compare", changeFrequency: "monthly", priority: 0.8 },
    { path: "/tools", changeFrequency: "monthly", priority: 0.7 },
    { path: "/tools/saturation-checker", changeFrequency: "monthly", priority: 0.8 },
    { path: "/tools/fee-calculator", changeFrequency: "monthly", priority: 0.8 },
    { path: "/tools/profit-calculator", changeFrequency: "monthly", priority: 0.7 },
    { path: "/blog", changeFrequency: "weekly", priority: 0.7 },
    { path: "/about", changeFrequency: "monthly", priority: 0.6 },
    { path: "/contact", changeFrequency: "monthly", priority: 0.5 },
    { path: "/privacy", changeFrequency: "monthly", priority: 0.3 },
    { path: "/terms", changeFrequency: "monthly", priority: 0.3 },
  ];

  const staticEntries: MetadataRoute.Sitemap = routes.map(({ path, changeFrequency, priority }) => ({
    url: `${baseUrl}${path}`,
    lastModified: new Date(),
    changeFrequency,
    priority,
  }));

  const blogEntries: MetadataRoute.Sitemap = getVisiblePosts().map((post) => ({
    url: `${baseUrl}/blog/${post.slug}`,
    lastModified: new Date(post.date),
    changeFrequency: "monthly",
    priority: 0.6,
  }));

  return [...staticEntries, ...blogEntries];
}
