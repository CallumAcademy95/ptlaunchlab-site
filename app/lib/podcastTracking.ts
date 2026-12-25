// Podcast listen tracking: which platform people leave for, and whether they
// press play on the embedded episode. Pure pieces live here so they can be
// unit-tested; the click/embed components fire them.
//
// GA4:  podcast_listen_click {platform, episode, placement, position?}
//       podcast_play         {platform: "youtube_embed", episode, placement}
//       podcast_episode_select {episode, placement}
// Meta: PodcastListenClick / PodcastPlay / PodcastEpisodeSelect (trackCustom,
//       same fields). Kept as three separate signals, weakest first:
//       select (opened an episode page) < listen click (left for a platform)
//       and play (started the embedded player on our site).

export type ListenPlatform = "youtube" | "spotify" | "apple" | "amazon" | "rss";

export const LISTEN_EVENT = "podcast_listen_click";
export const LISTEN_META_EVENT = "PodcastListenClick";
export const PLAY_EVENT = "podcast_play";
export const PLAY_META_EVENT = "PodcastPlay";
export const SELECT_EVENT = "podcast_episode_select";
export const SELECT_META_EVENT = "PodcastEpisodeSelect";
/** "Get new episodes by email" signups: {episode, placement}. Deliberately a
 * custom event, not Lead, so ads never optimise towards newsletter signups. */
export const EMAIL_SIGNUP_EVENT = "podcast_email_signup";
export const EMAIL_SIGNUP_META_EVENT = "PodcastEmailSignup";

/** `episode` is the episode slug, or "show" for show-level links.
 * `position` (1-based) is where the link sat in an ordered button row, so
 * device-ordered follow buttons can be compared fairly. */
export function listenParams(platform: ListenPlatform, episode: string, placement: string, position?: number) {
  return position === undefined ? { platform, episode, placement } : { platform, episode, placement, position };
}

// ─── Follow buttons (/podcast hero) ─────────────────────────────────────────
// The hero asks people to FOLLOW the show on the app they already use. Order
// is by device: Apple first on iPhone/iPad, Spotify first on Android.

export type FollowPlatform = "spotify" | "apple" | "youtube";
export type FollowOs = "ios" | "android" | "other";

/** Which device family a browser is. Self-contained (no outside references)
 * because its source is also inlined as a tiny pre-paint script, so the
 * server-rendered buttons are already in the right order before React loads.
 * iPadOS 13+ reports a Mac user agent; touch points tell them apart. */
export function detectFollowOs(ua: string, platform: string, maxTouchPoints: number): FollowOs {
  if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
  if ((/Macintosh/i.test(ua) || platform === "MacIntel") && maxTouchPoints > 1) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "other";
}

/** detectFollowOs as an inline script: tags the script's parent element with
 * data-follow-os before first paint (globals.css turns that into CSS order).
 * Kept in step with detectFollowOs by tests/podcastTracking.test.mts. */
export const FOLLOW_OS_SCRIPT =
  '(function(s){try{var n=navigator,u=n.userAgent||"",' +
  'o=/iPhone|iPad|iPod/i.test(u)||((/Macintosh/i.test(u)||n.platform==="MacIntel")&&(n.maxTouchPoints||0)>1)?"ios":/Android/i.test(u)?"android":"other";' +
  's.parentNode.setAttribute("data-follow-os",o)}catch(e){}})(document.currentScript)';

export const DEFAULT_FOLLOW_ORDER: readonly FollowPlatform[] = ["spotify", "apple", "youtube"];

/** Button order for a device. Android has no built-in Apple Podcasts app, so
 * Apple drops to last there. */
export function followOrder(os: FollowOs): FollowPlatform[] {
  if (os === "ios") return ["apple", "spotify", "youtube"];
  if (os === "android") return ["spotify", "youtube", "apple"];
  return [...DEFAULT_FOLLOW_ORDER];
}

/** Channel URL that opens YouTube's "Subscribe?" prompt on arrival. */
export function youTubeSubscribeUrl(channelUrl: string): string {
  const u = new URL(channelUrl);
  u.searchParams.set("sub_confirmation", "1");
  return u.toString();
}

/** The show's YouTube channel, opening on the subscribe prompt. */
export const PODCAST_YOUTUBE_SUBSCRIBE_URL = youTubeSubscribeUrl("https://www.youtube.com/@ptlaunchlab");

/** The recommended first episode on /podcast: a career-change story, the
 * listener this show exists for. */
export const START_HERE_SLUG = "how-gemma-left-her-corporate-job-to-become-a-personal-trainer";

/** The six episodes /podcast shows first, for someone thinking about becoming
 * a PT. Everything else sits behind "View all episodes". Order = display order. */
export const FEATURED_SLUGS = [
  "is-becoming-a-personal-trainer-still-worth-it-the-honest-answer",
  "3-things-i-wish-i-knew-before-becoming-a-personal-trainer-luke-mccarthy",
  "from-architect-to-online-personal-trainer-quitting-a-career-to-coach",
  "from-46-stone-to-qualified-personal-trainer-jack-atkinson",
  "what-puregym-looks-for-when-hiring-personal-trainers-mac-livock",
  "sick-of-the-9-5-how-to-build-a-fitness-career-you-actually-want",
] as const;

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
