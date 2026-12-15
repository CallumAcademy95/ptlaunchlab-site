// tests/podcastEmailSignup.test.mts
//
// WHAT THIS PROTECTS
//
// The podcast email box adds people to one MailerLite group and nothing else:
// never a Lead, never a success message when MailerLite did not add them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const code = (p: string) => src(p).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

test("signup box is on /podcast and every episode page, above the long content", () => {
  const list = src("app/podcast/PodcastPage.tsx");
  const at = list.indexOf('<PodcastEmailSignup episode="show" placement="podcast_page" />');
  assert.ok(at > list.indexOf('placement="podcast_taster_follow"') && at < list.indexOf("SIX TO START WITH"));
  const ep = src("app/podcast/[slug]/page.tsx");
  const epAt = ep.indexOf('<PodcastEmailSignup episode={slug} placement="episode_page" />');
  assert.ok(epAt > ep.indexOf("<PodcastEmbed") && epAt < ep.indexOf("{/* TRANSCRIPT */}"));
});

test("a signup is a custom event, never a Lead", () => {
  const c = code("app/components/PodcastEmailSignup.tsx");
  assert.match(c, /if \(data\.added\) \{[\s\S]*trackEvent\(EMAIL_SIGNUP_EVENT, params\)/, "only counted when really added");
  assert.doesNotMatch(c, /["']Lead["']/);
  const r = code("app/api/podcast-signup/route.ts");
  assert.ok(r.length > 500);
  assert.doesNotMatch(r, /sendCapiEvent|["']Lead["']|supabase|zapier/i);
});

test("failures and unsubscribed addresses are not reported as success", () => {
  const r = code("app/api/podcast-signup/route.ts");
  assert.match(r, /status && status !== "active"[\s\S]*?success: false[\s\S]*?status: 409/);
  assert.match(r, /catch \(err\)[\s\S]*?success: false[\s\S]*?status: 502/);
});
