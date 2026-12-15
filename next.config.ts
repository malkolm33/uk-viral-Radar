import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "i.ebayimg.com" },
      { protocol: "https", hostname: "picsum.photos" },
      { protocol: "https", hostname: "images.unsplash.com" },
    ],
  },
  // The separate weekly "fastest rising" posts were replaced on 15 Dec 2026 by
  // one page that is updated in place. Old addresses go to the new page.
  async redirects() {
    return [
      "uk-fastest-rising-products-week-2026-11-16",
      "uk-fastest-rising-products-week-2026-11-17",
      "fastest-rising-products-uk-2026-11-24",
    ].map((slug) => ({ source: `/blog/${slug}`, destination: "/uk-rising-products", permanent: true }));
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;