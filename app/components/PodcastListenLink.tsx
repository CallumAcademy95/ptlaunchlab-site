"use client";

import type { CSSProperties, ReactNode } from "react";
import { trackEvent } from "@/app/lib/gtag";
import { LISTEN_EVENT, LISTEN_META_EVENT, listenParams, type ListenPlatform } from "@/app/lib/podcastTracking";

/**
 * A podcast platform link (YouTube, Spotify, Apple, Amazon, RSS) that sends
 * podcast_listen_click to GA4 and PodcastListenClick to the Meta pixel
 * (only if the pixel loaded, i.e. advertising consent was given). Opens in a
 * new tab, so the event has time to send.
 */
export default function PodcastListenLink({
  href,
  platform,
  episode,
  placement,
  position,
  className,
  style,
  ariaLabel,
  children,
}: {
  href: string;
  platform: ListenPlatform;
  episode: string;
  placement: string;
  /** 1-based slot in an ordered button row; sent with the event. */
  position?: number;
  className?: string;
  style?: CSSProperties;
  ariaLabel?: string;
  children: ReactNode;
}) {
  const onClick = () => {
    const params = listenParams(platform, episode, placement, position);
    trackEvent(LISTEN_EVENT, params);
    try {
      if (typeof window.fbq === "function") window.fbq("trackCustom", LISTEN_META_EVENT, params);
    } catch {}
  };
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={ariaLabel}
      onClick={onClick}
      data-listen-platform={platform}
      className={className}
      style={style}
    >
      {children}
    </a>
  );
}
