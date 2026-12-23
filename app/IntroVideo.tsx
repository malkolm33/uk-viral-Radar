"use client";

import { useEffect, useRef } from "react";

// The 33-second intro video. It is silent, so it may start by itself - but not
// for visitors who asked their device for reduced motion: they get the still
// poster and the normal play button instead.
export default function IntroVideo() {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;
    video.play().catch(() => {
      /* autoplay refused by the browser: the controls are there */
    });
  }, []);

  return (
    <video
      ref={ref}
      className="h-full w-full"
      src="/videos/uk-viral-radar-intro.mp4"
      poster="/videos/uk-viral-radar-intro-poster.jpg"
      width={1280}
      height={720}
      muted
      loop
      playsInline
      controls
      preload="metadata"
      aria-label="33-second silent introduction to UK Viral Radar: free checking tools and a daily interest score for UK online sellers"
    />
  );
}
