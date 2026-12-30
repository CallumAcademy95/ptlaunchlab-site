// tests/careerPlannerEmail.test.mts
// WHAT THIS PROTECTS: the email must not promise £200 (the promo is a browser
// cookie and may not apply on another device) and must not forecast income.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCareerPlanEmail } from "../app/lib/careerPlannerEmail.ts";
import { computeCareerPlanV2 } from "../app/lib/careerPlannerV2.ts";
import { readFileSync } from "node:fs";

const plan = computeCareerPlanV2({ why: "outgrown_job", job: "desk", goal: "part_time", timeframe: "30_days",
  blocker: "clients", blockerNote: null, hours: "5_10", training: "regular", region: "Leeds" as never, town: "Leeds", payment: "monthly" },
  new Date("2026-10-06T12:00:00Z"));

test("subject and greeting use the first name", () => {
  const e = buildCareerPlanEmail("Sarah", plan, new Date("2026-10-06T12:00:00Z"));
  assert.equal(e.subject, "Sarah, here's your PT Career Plan");
  assert.match(e.text, /^Hi Sarah,/);
});

test("New Year: the subject and title say 2027 until the end of January, then go back", () => {
  const jan = buildCareerPlanEmail("Sarah", plan, new Date("2027-01-31T12:00:00Z"));
  assert.equal(jan.subject, "Sarah, here's your 2027 PT Career Plan");
  assert.match(jan.html, /Your 2027 PT Career Plan, Sarah/);
  assert.equal(buildCareerPlanEmail("Sarah", plan, new Date("2027-02-01T09:00:00Z")).subject, "Sarah, here's your PT Career Plan");
});

test("no £200, no income, no mentor name", () => {
  const e = buildCareerPlanEmail("Sarah", plan);
  for (const body of [e.html, e.text]) {
    assert.ok(!/£200|income|Josh|Axis|guarantee/i.test(body));
  }
});

test("contains the plan and both links", () => {
  const e = buildCareerPlanEmail("Sarah", plan);
  assert.ok(e.text.includes(plan.goal) && e.text.includes(plan.route) && e.text.includes(plan.timeline.qualify));
  assert.ok(e.html.includes("https://ptlaunchlab.co.uk/book-call") && e.html.includes("https://ptlaunchlab.co.uk/courses"));
});

test("one main button (the call); the course link is a P.S. after the sign-off", () => {
  const e = buildCareerPlanEmail("Sarah", plan);
  // Only one styled button: two competing asks dilute the click.
  assert.equal((e.html.match(/display:inline-block/g) ?? []).length, 1);
  const btn = e.html.match(/<a href="([^"]+)"[^>]*display:inline-block[^>]*>([^<]+)<\/a>/);
  assert.ok(btn && btn[1].startsWith("https://ptlaunchlab.co.uk/book-call"));
  assert.match(btn[2], /talk your plan through/i);
  for (const body of [e.html, e.text]) {
    const ps = body.indexOf("P.S.");
    assert.ok(ps > body.indexOf("Callum"), "P.S. comes after the sign-off");
    assert.ok(body.indexOf("https://ptlaunchlab.co.uk/courses") > ps, "course link sits in the P.S.");
  }
});

test("the YouTube link comes last, as plain text after the course link", () => {
  const e = buildCareerPlanEmail("Sarah", plan);
  for (const body of [e.html, e.text]) {
    const yt = body.indexOf("https://www.youtube.com/@ptlaunchlab?sub_confirmation=1");
    assert.ok(yt > body.indexOf("https://ptlaunchlab.co.uk/courses"));
  }
});

test("escapes HTML in the name", () => {
  assert.ok(!buildCareerPlanEmail("<b>x</b>", plan).html.includes("<b>x</b>"));
});

// Booking v2 podcast pick (spec 2026-12-30-planner-booking-v2-design.md §5).
import { podcastPick } from "../app/lib/plannerPodcastPick.ts";
import { podcastPickEnabled } from "../app/lib/planReview.ts";

test("no pick: the P.P.S. is still the channel link (flags off = today's email)", () => {
  const e = buildCareerPlanEmail("Sarah", plan, new Date("2026-10-06T12:00:00Z"));
  assert.match(e.text, /P\.P\.S\. Want to hear what the job is really like\? Follow our podcast on YouTube: https:\/\/www\.youtube\.com\/@ptlaunchlab/);
  assert.match(e.html, /Follow our podcast on YouTube<\/a>/);
});

test("with a pick: the P.P.S. is the chosen episode, in both text and html, and the channel link goes", () => {
  const pick = podcastPick({ blocker: "clients", job: "desk", goal: "part_time" });
  const e = buildCareerPlanEmail("Sarah", plan, new Date("2026-10-06T12:00:00Z"), pick);
  for (const body of [e.text, e.html]) {
    assert.ok(body.includes(pick.url));
    assert.ok(body.includes("Luke Whiston"));
    assert.ok(!/Follow our podcast on YouTube/.test(body));
    assert.ok(!/£200|income|guarantee/i.test(body));
  }
});

test("the route only passes a pick when both flags are on (all four combinations)", () => {
  const combos: [string | undefined, string | undefined, boolean][] = [
    [undefined, undefined, false], ["true", undefined, false], [undefined, "true", false], ["true", "true", true],
  ];
  for (const [v2, pick, want] of combos) {
    assert.equal(podcastPickEnabled({ PLANNER_BOOKING_V2: v2, PLANNER_PODCAST_PICK: pick }), want, `${v2}/${pick}`);
  }
  const route = readFileSync(new URL("../app/api/career-planner/route.ts", import.meta.url), "utf8");
  assert.match(route, /if \(podcastPickEnabled\(\)\) plan\.pick = podcastPick\(d\.answers\);/);
  // pick is left undefined, so the email's default (plan.pick) applies.
  assert.match(route, /buildCareerPlanEmail\(d\.firstName, plan, undefined, undefined, undefined, bookUrl\)/, "the email reads plan.pick");
});

test("the email picks up plan.pick by default; a plan without one keeps the channel P.P.S.", () => {
  const pick = podcastPick({ blocker: "time", job: "desk", goal: "part_time" });
  const withPick = buildCareerPlanEmail("Sarah", { ...plan, pick }, new Date("2026-10-06T12:00:00Z"));
  assert.ok(withPick.text.includes(pick.url));
  const none = buildCareerPlanEmail("Sarah", { ...plan, pick: null }, new Date("2026-10-06T12:00:00Z"));
  assert.match(none.text, /Follow our podcast on YouTube/);
});

test("booking v2 names the call 'PT Plan Review' in text and html; flag off keeps the old label", () => {
  const at = new Date("2026-10-06T12:00:00Z");
  const on = buildCareerPlanEmail("Sarah", plan, at, undefined, true);
  const off = buildCareerPlanEmail("Sarah", plan, at, undefined, false);
  for (const s of [on.text, on.html]) {
    assert.ok(s.includes("Book your PT Plan Review with Callum (30 min)"));
    assert.ok(!s.includes("Talk your plan through with Callum"));
  }
  for (const s of [off.text, off.html]) {
    assert.ok(s.includes("Talk your plan through with Callum (30 min)"));
    assert.ok(!s.includes("PT Plan Review"));
  }
});
