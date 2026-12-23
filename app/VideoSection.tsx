import Link from "next/link";
import IntroVideo from "./IntroVideo";

export default function VideoSection() {
  return (
    <section className="py-12" aria-labelledby="intro-video">
      <div className="mx-auto max-w-3xl text-center">
        <h2 id="intro-video" className="text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
          What it does, in 33 seconds
        </h2>
        <p className="mt-3 text-sm text-[#64748B] sm:text-base">
          Free checking tools and a daily interest score for UK online sellers. No sound needed.
        </p>
        <div className="mx-auto mt-8 aspect-video overflow-hidden rounded-2xl border border-[#BAE6FD] bg-[#E0F2FE] shadow-sm">
          <IntroVideo />
        </div>
        <p className="mt-3 text-xs text-[#64748B]">
          The checker result and the example figures in the video are illustrations with their dates shown on screen. Scores show
          online interest, not sales.
        </p>
        <div className="mt-5">
          <Link
            href="/tools/saturation-checker"
            className="inline-block rounded-full bg-[#15803D] px-6 py-3 text-sm font-semibold text-white"
          >
            Try the saturation checker
          </Link>
        </div>
      </div>
    </section>
  );
}
