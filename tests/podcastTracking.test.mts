// tests/podcastTracking.test.mts
//
// WHAT THIS PROTECTS
//
// The Meta podcast test is judged on listen clicks and embedded plays, not
// CPC. Every platform link on /podcast and the episode pages must go through
// PodcastListenLink (GA4 podcast_listen_click + Meta PodcastListenClick), the
// episode embed must have the JS API on and fire podcast_play once, and
// /podcast must show a "Start here" episode.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  isYouTubePlaying,
  listenParams,
  spotifyUrlFor,
  youTubeEmbedUrl,
  START_HERE_SLUG,
  FEATURED_SLUGS,
  SPOTIFY_EPISODES,
} from "../app/lib/podcastTracking.ts";

const src = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const SHOW = "https://open.spotify.com/show/48anYoBnXBDxlwfoSzXEBw";

test("listenParams carries platform, episode and placement", () => {
  assert.deepEqual(listenParams("spotify", "show", "podcast_hero"), { platform: "spotify", episode: "show", placement: "podcast_hero" });
});

test("Spotify links go to the episode when known, else the show", () => {
  assert.equal(spotifyUrlFor("how-much-should-a-personal-trainer-charge", SHOW), "https://open.spotify.com/episode/2c4A0OR5ewP8K3r55u6l8r");
  assert.equal(spotifyUrlFor("not-on-spotify-list", SHOW), SHOW);
  for (const u of Object.values(SPOTIFY_EPISODES)) assert.match(u, /^https:\/\/open\.spotify\.com\/episode\/[A-Za-z0-9]{22}$/);
});

test("embed URL turns the JS API on", () => {
  assert.equal(youTubeEmbedUrl("abc123"), "https://www.youtube.com/embed/abc123?enablejsapi=1");
});

test("isYouTubePlaying: only PLAYING from YouTube origins", () => {
  const yt = "https://www.youtube.com";
  assert.equal(isYouTubePlaying(yt, JSON.stringify({ event: "onStateChange", info: 1 })), true);
  assert.equal(isYouTubePlaying(yt, JSON.stringify({ event: "infoDelivery", info: { playerState: 1 } })), true);
  assert.equal(isYouTubePlaying(yt, JSON.stringify({ event: "onStateChange", info: 2 })), false, "paused");
  assert.equal(isYouTubePlaying(yt, JSON.stringify({ event: "infoDelivery", info: { currentTime: 3 } })), false);
  assert.equal(isYouTubePlaying("https://evil.example", JSON.stringify({ event: "onStateChange", info: 1 })), false);
  assert.equal(isYouTubePlaying(yt, "not json"), false);
  assert.equal(isYouTubePlaying(yt, { event: "onStateChange", info: 1 }), true, "object payloads too");
});

test("PodcastListenLink fires GA4 and Meta events", () => {
  const c = src("app/components/PodcastListenLink.tsx");
  assert.match(c, /^"use client"/);
  assert.match(c, /trackEvent\(LISTEN_EVENT, params\)/);
  assert.match(c, /fbq\("trackCustom", LISTEN_META_EVENT, params\)/);
  const lib = src("app/lib/podcastTracking.ts");
  assert.match(lib, /LISTEN_EVENT = "podcast_listen_click"/);
  assert.match(lib, /LISTEN_META_EVENT = "PodcastListenClick"/);
  assert.match(lib, /PLAY_EVENT = "podcast_play"/);
  assert.match(lib, /PLAY_META_EVENT = "PodcastPlay"/);
});

test("PodcastEmbed fires once on first play", () => {
  const c = src("app/components/PodcastEmbed.tsx");
  assert.match(c, /fired\.current = true/);
  assert.match(c, /trackEvent\(PLAY_EVENT, params\)/);
  assert.match(c, /fbq\("trackCustom", PLAY_META_EVENT, params\)/);
  assert.match(c, /e\.source !== ref\.current\?\.contentWindow/, "only listens to its own iframe");
});

const PLATFORM_HOSTS = /href=\{?["'`]?https:\/\/(open\.spotify\.com|podcasts\.apple\.com|music\.amazon\.com|www\.youtube\.com\/(watch|@|channel)|api\.riverside\.com)/;

for (const file of ["app/podcast/PodcastPage.tsx", "app/podcast/[slug]/page.tsx"]) {
  test(`${file}: no untracked platform links`, () => {
    const s = src(file);
    // Every <a ...> block: none may point at a listening platform.
    for (const m of s.matchAll(/<a\b[^>]*>/g)) {
      assert.doesNotMatch(m[0], PLATFORM_HOSTS, `plain <a> to a platform: ${m[0].slice(0, 120)}`);
      assert.doesNotMatch(m[0], /href=\{(spotifyUrl|youtubeUrl|appleUrl|amazonUrl|rssUrl|ytUrl|SPOTIFY_SHOW_URL|APPLE_PODCAST_URL|AMAZON_MUSIC_URL)\}/, `plain <a> to a platform: ${m[0].slice(0, 120)}`);
    }
    assert.match(s, /<PodcastListenLink/);
  });
}

test("/podcast hero links are all tracked, incl. RSS", () => {
  const s = src("app/podcast/PodcastPage.tsx");
  for (const p of ["spotify", "youtube", "apple", "amazon", "rss"]) assert.match(s, new RegExp(`platform="${p}"`));
});

test("episode page: embed is tracked, Spotify goes to the episode", () => {
  const s = src("app/podcast/[slug]/page.tsx");
  assert.match(s, /<PodcastEmbed videoId=\{meta\.id\} episode=\{slug\}/);
  assert.doesNotMatch(s, /<iframe/);
  assert.match(s, /href=\{spotifyUrlFor\(slug, SPOTIFY_SHOW_URL\)\}/);
});

test("/podcast plays the Start here episode in the hero, and it exists", () => {
  const s = src("app/podcast/PodcastPage.tsx");
  assert.match(s, /Start here: Gemma/);
  assert.match(s, /<PodcastEmbed videoId=\{startHere\.id\} episode=\{startHere\.slug\}[^>]*placement="podcast_hero" eager/);
  // The player comes before any other section: it is the first-screen action.
  assert.ok(s.indexOf("<PodcastEmbed") < s.indexOf("SIX TO START WITH"), "player sits in the hero");
  assert.match(src("app/podcast/page.tsx"), new RegExp(`slug: "${START_HERE_SLUG}"`));
});

test("/podcast shows six featured episodes, all real, the rest folded but still in the HTML", () => {
  assert.equal(FEATURED_SLUGS.length, 6);
  assert.equal(new Set(FEATURED_SLUGS).size, 6, "no duplicates");
  const list = src("app/podcast/page.tsx");
  for (const slug of FEATURED_SLUGS) assert.match(list, new RegExp(`slug: "${slug}"`), `featured slug missing: ${slug}`);
  assert.ok(!FEATURED_SLUGS.includes(START_HERE_SLUG as never), "hero episode is not repeated in the six");
  const s = src("app/podcast/PodcastPage.tsx");
  assert.match(s, /<details[^>]*>/, "archive uses <details> so links render server-side");
  assert.match(s, /View all \{episodes\.length\} episodes/);
});

test("episode cards fire podcast_episode_select, kept apart from listens and plays", () => {
  const c = src("app/components/PodcastEpisodeLink.tsx");
  assert.match(c, /^"use client"/);
  assert.match(c, /trackEvent\(SELECT_EVENT, params\)/);
  assert.match(c, /fbq\("trackCustom", SELECT_META_EVENT, params\)/);
  const lib = src("app/lib/podcastTracking.ts");
  assert.match(lib, /SELECT_EVENT = "podcast_episode_select"/);
  assert.match(lib, /SELECT_META_EVENT = "PodcastEpisodeSelect"/);
  const s = src("app/podcast/PodcastPage.tsx");
  assert.doesNotMatch(s, /<a\b[^>]*href=\{`\/podcast\/\$\{/, "episode links go through PodcastEpisodeLink");
  assert.match(s, /<PodcastEpisodeLink/);
});

test("episode page: player is in the first screen, above the platform buttons", () => {
  const s = src("app/podcast/[slug]/page.tsx");
  const embed = s.indexOf("<PodcastEmbed");
  assert.ok(embed > s.indexOf("{meta.title}") && embed < s.indexOf('placement="episode_header"'), "player between title and buttons");
});

test("PodcastEmbed sends its placement with podcast_play", () => {
  const c = src("app/components/PodcastEmbed.tsx");
  assert.match(c, /placement = "episode_embed"/);
  assert.match(c, /\{ platform: "youtube_embed", episode, placement \}/);
});

test("cookie banner is compact on phones", () => {
  const css = src("app/globals.css");
  assert.match(css, /@media \(max-width: 640px\) \{\s*\.cky-consent-container\.cky-banner-bottom/);
});
