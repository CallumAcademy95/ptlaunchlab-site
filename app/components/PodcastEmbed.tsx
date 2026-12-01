"use client";

import { useEffect, useRef } from "react";
import { trackEvent } from "@/app/lib/gtag";
import { PLAY_EVENT, PLAY_META_EVENT, isYouTubePlaying, youTubeEmbedUrl } from "@/app/lib/podcastTracking";

/**
 * The episode's YouTube embed, with play tracking. No IFrame API script: the
 * embed runs with enablejsapi=1, we send it the "listening" handshake on load,
 * and it posts its play state back. (No origin param: it would have to be
 * set after hydration, which reloads the iframe.) The first PLAYING state per page view
 * fires podcast_play (GA4) and PodcastPlay (Meta pixel, if consented).
 */
export default function PodcastEmbed({
  videoId,
  episode,
  title,
  placement = "episode_embed",
  eager = false,
}: {
  videoId: string;
  episode: string;
  title: string;
  /** Where the player sits, sent with podcast_play (e.g. "podcast_hero"). */
  placement?: string;
  /** Load straight away: for a player in the first screen. */
  eager?: boolean;
}) {
  const ref = useRef<HTMLIFrameElement>(null);
  const fired = useRef(false);
  const handshake = () => {
    ref.current?.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: episode, channel: "widget" }), "*");
  };

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (fired.current || e.source !== ref.current?.contentWindow) return;
      if (!isYouTubePlaying(e.origin, e.data)) return;
      fired.current = true;
      const params = { platform: "youtube_embed", episode, placement };
      trackEvent(PLAY_EVENT, params);
      try {
        if (typeof window.fbq === "function") window.fbq("trackCustom", PLAY_META_EVENT, params);
      } catch {}
    };
    window.addEventListener("message", onMessage);
    // The iframe may finish loading before hydration, missing onLoad: resend
    // the handshake a few times (the player ignores repeats).
    const timers = [0, 1500, 4000].map((ms) => window.setTimeout(handshake, ms));
    return () => {
      window.removeEventListener("message", onMessage);
      timers.forEach((t) => window.clearTimeout(t));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [episode, placement]);


  return (
    <iframe
      ref={ref}
      src={youTubeEmbedUrl(videoId)}
      title={title}
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
      allowFullScreen
      loading={eager ? "eager" : "lazy"}
      onLoad={handshake}
      className="w-full h-full"
    />
  );
}
