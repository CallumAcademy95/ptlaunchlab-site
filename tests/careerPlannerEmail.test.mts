// tests/careerPlannerEmail.test.mts
// WHAT THIS PROTECTS: the email must not promise £200 (the promo is a browser
// cookie and may not apply on another device) and must not forecast income.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCareerPlanEmail } from "../app/lib/careerPlannerEmail.ts";
import { computeCareerPlanV2 } from "../app/lib/careerPlannerV2.ts";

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
