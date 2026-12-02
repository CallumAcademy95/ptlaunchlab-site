"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import PodcastListenLink from "./PodcastListenLink";
import {
  DEFAULT_FOLLOW_ORDER,
  FOLLOW_OS_SCRIPT,
  detectFollowOs,
  followOrder,
  youTubeSubscribeUrl,
  type FollowOs,
  type FollowPlatform,
} from "@/app/lib/podcastTracking";

/**
 * Follow / Subscribe buttons for Spotify, Apple Podcasts and YouTube, ordered
 * for the visitor's device (Apple first on iPhone/iPad, Spotify first on
 * Android). Each click sends podcast_listen_click / PodcastListenClick with
 * {platform, episode: "show", placement, position}.
 *
 * No visible jump: the server renders the default order, and FOLLOW_OS_SCRIPT
 * (inline, runs as the HTML is parsed) tags the wrapper with data-follow-os so
 * CSS `order` shows the device order on first paint. Once hydrated, React
 * puts the DOM in the same order and marks the row data-ordered, which
 * switches the CSS off in the same commit, so nothing moves on screen and
 * the DOM (tab order, position param) ends up matching what people see.
 */
const noSubscribe = () => () => {};
const serverOs = () => null;
const clientOs = (): FollowOs => {
  const n = window.navigator;
  return detectFollowOs(n.userAgent, n.platform, n.maxTouchPoints || 0);
};

export default function PodcastFollowButtons({
  spotifyUrl,
  appleUrl,
  youtubeUrl,
  placement,
  size = "lg",
}: {
  spotifyUrl: string;
  appleUrl: string;
  /** The channel URL; the subscribe prompt query is added here. */
  youtubeUrl: string;
  placement: string;
  size?: "lg" | "sm";
}) {
  // null on the server and during hydration (so the HTML matches), then the
  // device's OS. On a client-side visit there is no server HTML, so the first
  // client render already has the right order.
  const os = useSyncExternalStore(noSubscribe, clientOs, serverOs);
  const order = os ? followOrder(os) : null;

  const lg = size === "lg";
  const items: Record<FollowPlatform, { href: string; label: string; icon: ReactNode }> = {
    spotify: { href: spotifyUrl, label: "Follow on Spotify", icon: <SpotifyIcon /> },
    apple: { href: appleUrl, label: "Follow on Apple Podcasts", icon: <ApplePodcastsIcon /> },
    youtube: { href: youTubeSubscribeUrl(youtubeUrl), label: "Subscribe on YouTube", icon: <YouTubeIcon /> },
  };

  const btn = lg
    ? "w-full sm:w-[340px] min-h-[56px] px-6 text-base md:text-lg gap-3"
    : "min-h-[44px] px-4 text-sm gap-2";

  return (
    <div suppressHydrationWarning className="follow-wrap">
      <script suppressHydrationWarning dangerouslySetInnerHTML={{ __html: FOLLOW_OS_SCRIPT }} />
      <div
        className={`follow-list flex ${lg ? "flex-col sm:items-center gap-3" : "flex-wrap justify-center gap-2"}`}
        data-ordered={order ? "" : undefined}
      >
        {(order ?? DEFAULT_FOLLOW_ORDER).map((p, i) => (
          <PodcastListenLink
            key={p}
            href={items[p].href}
            platform={p}
            episode="show"
            placement={placement}
            position={i + 1}
            className={`inline-flex items-center justify-center rounded-full bg-card border border-gold/40 text-white font-bold hover:border-gold hover:bg-surface transition-colors ${btn}`}
          >
            <span className={lg ? "w-6 h-6 shrink-0" : "w-4 h-4 shrink-0"}>{items[p].icon}</span>
            {items[p].label}
          </PodcastListenLink>
        ))}
      </div>
    </div>
  );
}

function SpotifyIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-full h-full" fill="#1ED760" aria-hidden="true">
      <path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z" />
    </svg>
  );
}

function ApplePodcastsIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-full h-full" aria-hidden="true">
      <defs>
        <linearGradient id="apl-pod" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#F452FF" />
          <stop offset="1" stopColor="#832BC1" />
        </linearGradient>
      </defs>
      <rect width="24" height="24" rx="5.5" fill="url(#apl-pod)" />
      <g fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round">
        <path d="M7.6 16.4a6.2 6.2 0 1 1 8.8 0" />
        <path d="M9.7 13.9a3.1 3.1 0 1 1 4.6 0" />
      </g>
      <circle cx="12" cy="10.9" r="1.5" fill="#fff" />
      <path d="M12 13.4c.9 0 1.3.5 1.2 1.3l-.5 4.1c-.1.6-.3.9-.7.9s-.6-.3-.7-.9l-.5-4.1c-.1-.8.3-1.3 1.2-1.3z" fill="#fff" />
    </svg>
  );
}

function YouTubeIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-full h-full" aria-hidden="true">
      <path fill="#FF0000" d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814z" />
      <path fill="#fff" d="M9.545 15.568V8.432L15.818 12z" />
    </svg>
  );
}
