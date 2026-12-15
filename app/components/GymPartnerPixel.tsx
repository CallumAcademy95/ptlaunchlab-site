"use client";
import { useEffect } from "react";

// A partner gym's own Meta Pixel, on that gym's planner page only, so the gym's
// ad account can optimise for leads without access to ours.
//
// It waits for our consent-gated loader (app/layout.tsx): before advertising
// consent, window.fbq is a no-op and nothing here runs. Once added, the Lead that
// submitLead fires reaches both pixels. Links off the page are plain <a> tags, so
// the next page is a full load and this pixel does not follow the visitor there.
export default function GymPartnerPixel({ pixelId }: { pixelId?: string }) {
  useEffect(() => {
    if (!pixelId || !/^\d{10,20}$/.test(pixelId)) return;
    const timer = setInterval(() => {
      const w = window as unknown as { fbq?: (...a: unknown[]) => void; __ptllPixelLoaded?: boolean };
      if (!w.__ptllPixelLoaded || typeof w.fbq !== "function") return;
      clearInterval(timer);
      w.fbq("init", pixelId);
      w.fbq("trackSingle", pixelId, "PageView");
    }, 500);
    return () => clearInterval(timer);
  }, [pixelId]);
  return null;
}
