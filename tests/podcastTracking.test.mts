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
  DEFAULT_FOLLOW_ORDER,
  FOLLOW_OS_SCRIPT,
  detectFollowOs,
  followOrder,
  youTubeSubscribeUrl,
} from "../app/lib/podcastTracking.ts";

const src = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const SHOW = "https://open.spotify.com/show/48anYoBnXBDxlwfoSzXEBw";

test("listenParams carries platform, episode and placement", () => {
  assert.deepEqual(listenParams("spotify", "show", "podcast_hero"), { platform: "spotify", episode: "show", placement: "podcast_hero" });
});

test("listenParams adds position only when given", () => {
  assert.deepEqual(listenParams("apple", "show", "podcast_hero_follow", 1), { platform: "apple", episode: "show", placement: "podcast_hero_follow", position: 1 });
  assert.ok(!("position" in listenParams("apple", "show", "podcast_hero_follow")));
});

// Real user agents. iPadOS 13+ claims to be a Mac; touch points give it away.
const UA = {
  iphone: ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1", "iPhone", 5],
  iphoneFbApp: ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 [FBAN/FBIOS;FBAV/490.0.0.38.109;FBDV/iPhone16,2;FBMD/iPhone;FBSN/iOS;FBSV/18.1;FBLC/en_GB]", "iPhone", 5],
  ipadOld: ["Mozilla/5.0 (iPad; CPU OS 12_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/12.1 Mobile/15E148 Safari/604.1", "iPad", 5],
  ipadOS: ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15", "MacIntel", 5],
  mac: ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15", "MacIntel", 0],
  android: ["Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36", "Linux armv81", 5],
  androidFbApp: ["Mozilla/5.0 (Linux; Android 14; SM-S921B Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.39 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/490.0.0.50.82;]", "Linux aarch64", 5],
  windows: ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36", "Win32", 0],
  windowsTouch: ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36", "Win32", 10],
  empty: ["", "", 0],
} as const;
const EXPECTED_OS = { iphone: "ios", iphoneFbApp: "ios", ipadOld: "ios", ipadOS: "ios", mac: "other", android: "android", androidFbApp: "android", windows: "other", windowsTouch: "other", empty: "other" } as const;

test("detectFollowOs: iOS and iPadOS, Android, everything else", () => {
  for (const [k, [ua, platform, touch]] of Object.entries(UA)) {
    assert.equal(detectFollowOs(ua, platform, touch), EXPECTED_OS[k as keyof typeof UA], k);
  }
});

test("followOrder: Apple first on iOS, Spotify first on Android, default Spotify/Apple/YouTube", () => {
  assert.deepEqual([...DEFAULT_FOLLOW_ORDER], ["spotify", "apple", "youtube"]);
  assert.deepEqual(followOrder("other"), ["spotify", "apple", "youtube"]);
  assert.deepEqual(followOrder("ios"), ["apple", "spotify", "youtube"]);
  assert.deepEqual(followOrder("android"), ["spotify", "youtube", "apple"]);
  for (const os of ["ios", "android", "other"] as const) {
    assert.equal(new Set(followOrder(os)).size, 3, `${os}: all three, once each`);
  }
  assert.notEqual(followOrder("other"), DEFAULT_FOLLOW_ORDER, "a fresh array, not the shared default");
});

test("FOLLOW_OS_SCRIPT (pre-paint inline copy) agrees with detectFollowOs", () => {
  for (const [k, [ua, platform, touch]] of Object.entries(UA)) {
    const attrs: Record<string, string> = {};
    const parent = { setAttribute: (n: string, v: string) => { attrs[n] = v; } };
    new Function("navigator", "document", FOLLOW_OS_SCRIPT)(
      { userAgent: ua, platform, maxTouchPoints: touch },
      { currentScript: { parentNode: parent } },
    );
    assert.equal(attrs["data-follow-os"], detectFollowOs(ua, platform, touch), k);
  }
  // A broken environment must not throw on the page.
  assert.doesNotThrow(() => new Function("navigator", "document", FOLLOW_OS_SCRIPT)({}, {}));
});

test("pre-paint CSS order matches followOrder for every device", () => {
  // Server HTML is in DEFAULT order; globals.css moves Apple with `order`.
  const css = src("app/globals.css");
  const orderOf = (os: string) => {
    const rule = `[data-follow-os="${os}"] > .follow-list:not([data-ordered]) > [data-listen-platform="apple"] { order: `;
    const at = css.indexOf(rule);
    assert.ok(at >= 0, `CSS rule for ${os} not found`);
    return Number(css.slice(at + rule.length).match(/^-?\d+/)![0]);
  };
  const visual = (appleOrder: number) =>
    DEFAULT_FOLLOW_ORDER.map((p, i) => ({ p, o: p === "apple" ? appleOrder : 0, i }))
      .sort((a, b) => a.o - b.o || a.i - b.i)
      .map((x) => x.p);
  assert.deepEqual(visual(orderOf("ios")), followOrder("ios"));
  assert.deepEqual(visual(orderOf("android")), followOrder("android"));
  assert.deepEqual(visual(0), followOrder("other"));
  const c = src("app/components/PodcastFollowButtons.tsx");
  assert.match(c, /className={`follow-list /, "row carries the class the CSS targets");
  assert.match(c, /data-ordered=\{order \? "" : undefined\}/, "CSS switches off once React has ordered the DOM");
});

test("YouTube follow link opens the subscribe prompt", () => {
  assert.equal(youTubeSubscribeUrl("https://www.youtube.com/@ptlaunchlab"), "https://www.youtube.com/@ptlaunchlab?sub_confirmation=1");
  assert.equal(youTubeSubscribeUrl("https://www.youtube.com/@ptlaunchlab?x=1"), "https://www.youtube.com/@ptlaunchlab?x=1&sub_confirmation=1");
});

test("follow buttons: tracked, with position, hero and taster placements", () => {
  const c = src("app/components/PodcastFollowButtons.tsx");
  assert.match(c, /^"use client"/);
  assert.match(c, /<PodcastListenLink[\s\S]*?platform=\{p\}[\s\S]*?episode="show"[\s\S]*?placement=\{placement\}[\s\S]*?position=\{i \+ 1\}/);
  assert.match(c, /href: youTubeSubscribeUrl\(youtubeUrl\)/);
  assert.match(c, /useSyncExternalStore\(noSubscribe, clientOs, serverOs\)/, "server/hydration render uses the default order; the client then reorders");
  assert.match(c, /const serverOs = \(\) => null;/);
  for (const label of ["Follow on Spotify", "Follow on Apple Podcasts", "Subscribe on YouTube"]) assert.ok(c.includes(label), label);
  assert.match(src("app/components/PodcastListenLink.tsx"), /listenParams\(platform, episode, placement, position\)/);
  const s = src("app/podcast/PodcastPage.tsx");
  const hero = s.indexOf('placement="podcast_hero_follow"');
  const taster = s.indexOf('placement="podcast_taster_follow"');
  assert.ok(hero > 0 && taster > hero, "hero buttons, then taster buttons");
  assert.ok(hero < s.indexOf("<PodcastEmbed"), "follow buttons come before the player");
  assert.ok(taster > s.indexOf("<PodcastEmbed") && taster < s.indexOf("SIX TO START WITH"), "taster buttons sit under the player");
  assert.doesNotMatch(s, /Or listen on/, "the old small text line is gone");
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
  assert.match(s, /Not sure yet\? Start with Gemma&apos;s story/);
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
