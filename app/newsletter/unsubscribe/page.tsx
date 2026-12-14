import Link from "next/link";
import type { Metadata } from "next";
import UnsubscribeForm from "./UnsubscribeForm";

export const metadata: Metadata = {
  title: "Unsubscribe - UK Viral Radar",
  description: "Unsubscribe from the UK Viral Radar weekly email.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function UnsubscribePage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F7F8FA] px-6">
      <div className="w-full max-w-md rounded-lg border border-[#E4E7EC] bg-white p-8 text-center">
        <Link href="/" className="mb-6 inline-flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#0F172A] text-sm font-bold text-white">R</div>
          <span className="text-sm font-semibold text-[#0F172A]">UK Viral Radar</span>
        </Link>
        <h1 className="text-xl font-semibold text-[#0F172A]">Unsubscribe from the weekly email</h1>
        <p className="mt-2 text-sm text-[#64748B]">
          Press the button below and we will stop sending you the UK Viral Radar weekly email.
        </p>
        <UnsubscribeForm />
      </div>
    </main>
  );
}
