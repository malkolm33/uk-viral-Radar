"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// One shared footer for every page except the homepage (which has its own,
// fuller footer) and the admin page. Before this, only the homepage linked to
// About, Free Tools, Compare, Contact and Terms, so search engines found those
// pages through the sitemap alone.
const LINKS = [
  { href: "/dashboard", label: "Daily rankings" },
  { href: "/uk-rising-products", label: "This week's risers" },
  { href: "/uk-product-pulse", label: "UK Product Pulse" },
  { href: "/tools", label: "Free tools" },
  { href: "/tools/saturation-checker", label: "Saturation checker" },
  { href: "/tools/fee-calculator", label: "Fee calculator" },
  { href: "/tools/profit-calculator", label: "Profit calculator" },
  { href: "/compare", label: "Compare" },
  { href: "/blog", label: "Blog" },
  { href: "/about", label: "About and method" },
  { href: "/contact", label: "Contact" },
  { href: "/privacy", label: "Privacy Policy" },
  { href: "/terms", label: "Terms of Service" },
];

export default function SiteFooter() {
  const pathname = usePathname() || "/";
  if (pathname === "/" || pathname.startsWith("/admin")) return null;
  return (
    <footer className="site-footer mt-auto border-t border-[#E4E7EC] bg-white">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-3 px-6 py-8 sm:px-10">
        <nav aria-label="Site" className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-[#64748B]">
          <Link href="/" className="font-medium text-[#0F172A] hover:underline">UK Viral Radar</Link>
          {LINKS.filter((l) => l.href !== pathname).map((l) => (
            <Link key={l.href} href={l.href} className="hover:text-[#0F172A]">
              {l.label}
            </Link>
          ))}
        </nav>
        <p className="text-center text-xs text-[#64748B]">© {new Date().getFullYear()} UK Viral Radar. All rights reserved.</p>
      </div>
    </footer>
  );
}
