"use client";

import type { ReactNode } from "react";
import { trackEvent } from "@/app/lib/gtag";
import { SELECT_EVENT, SELECT_META_EVENT } from "@/app/lib/podcastTracking";

/**
 * A link to one of our own episode pages. Fires podcast_episode_select (GA4)
 * and PodcastEpisodeSelect (Meta pixel, only if it loaded, i.e. consented).
 * This is interest, not a listen: kept apart from PodcastListenClick and
 * PodcastPlay on purpose.
 */
export default function PodcastEpisodeLink({
  slug,
  placement,
  className,
  children,
}: {
  slug: string;
  placement: string;
  className?: string;
  children: ReactNode;
}) {
  const onClick = () => {
    const params = { episode: slug, placement };
    trackEvent(SELECT_EVENT, params);
    try {
      if (typeof window.fbq === "function") window.fbq("trackCustom", SELECT_META_EVENT, params);
    } catch {}
  };
  return (
    <a href={`/podcast/${slug}`} onClick={onClick} data-episode-select={slug} className={className}>
      {children}
    </a>
  );
}
