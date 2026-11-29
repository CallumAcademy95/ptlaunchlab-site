// Podcast listen tracking: which platform people leave for, and whether they
// press play on the embedded episode. Pure pieces live here so they can be
// unit-tested; the click/embed components fire them.
//
// GA4:  podcast_listen_click {platform, episode, placement}
//       podcast_play         {platform: "youtube_embed", episode, placement}
// Meta: PodcastListenClick / PodcastPlay (trackCustom, same fields) — the
//       source events for the "Podcast listen-clickers" custom audience.

export type ListenPlatform = "youtube" | "spotify" | "apple" | "amazon" | "rss";

export const LISTEN_EVENT = "podcast_listen_click";
export const LISTEN_META_EVENT = "PodcastListenClick";
export const PLAY_EVENT = "podcast_play";
export const PLAY_META_EVENT = "PodcastPlay";

/** `episode` is the episode slug, or "show" for show-level links. */
export function listenParams(platform: ListenPlatform, episode: string, placement: string) {
  return { platform, episode, placement };
}

/** The recommended first episode on /podcast: a career-change story, the
 * listener this show exists for. */
export const START_HERE_SLUG = "how-gemma-left-her-corporate-job-to-become-a-personal-trainer";

// Spotify episode pages, matched to site slugs by exact title (29 Nov 2026,
// from the public show page, which lists only the latest ~12 episodes).
// Anything not listed falls back to the show.
export const SPOTIFY_EPISODES: Record<string, string> = {
  "what-every-new-personal-trainer-gets-wrong-about-money": "https://open.spotify.com/episode/06tGRn8L87wId1PVCUnpQo",
  "how-much-should-a-personal-trainer-charge": "https://open.spotify.com/episode/2c4A0OR5ewP8K3r55u6l8r",
  "ai-glp-1s-and-the-death-of-the-20-personal-trainer": "https://open.spotify.com/episode/65dr0b6eC2EE321GhQzc97",
  "personal-trainer-red-flags-what-bad-trainers-get-wrong": "https://open.spotify.com/episode/6IOw9PIbdzatTp0QEUPUfU",
};

export function spotifyUrlFor(slug: string, showUrl: string): string {
  return SPOTIFY_EPISODES[slug] ?? showUrl;
}

/** Embed URL with the JS API on, so the page can hear play-state messages. */
export function youTubeEmbedUrl(videoId: string, origin?: string): string {
  const q = new URLSearchParams({ enablejsapi: "1" });
  if (origin) q.set("origin", origin);
  return `https://www.youtube.com/embed/${videoId}?${q.toString()}`;
}

const YT_ORIGINS = new Set(["https://www.youtube.com", "https://www.youtube-nocookie.com"]);

/** True when a postMessage from the embed says the player is PLAYING (1). */
export function isYouTubePlaying(origin: string, data: unknown): boolean {
  if (!YT_ORIGINS.has(origin)) return false;
  let msg: unknown = data;
  if (typeof data === "string") {
    try {
      msg = JSON.parse(data);
    } catch {
      return false;
    }
  }
  if (!msg || typeof msg !== "object") return false;
  const m = msg as { event?: unknown; info?: unknown };
  if (m.event === "onStateChange") return m.info === 1;
  if (m.event === "infoDelivery" && m.info && typeof m.info === "object") {
    return (m.info as { playerState?: unknown }).playerState === 1;
  }
  return false;
}
