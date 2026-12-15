import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import {
  GYM_PLANNER_SOURCE, GYM_PLANNER_STEPS, gymPlan, gymPlannerConsent, gymPlannerHeadline, gymPlannerSummary,
  type GymPlannerAnswers,
} from "../app/lib/gymPlanner.ts";
import { BLOCKER_VALUES, HOURS_VALUES, JOB_VALUES, TIMEFRAME_VALUES } from "../app/lib/careerPlannerV2.ts";
import { makeSideEffects } from "../app/lib/leadSideEffects.ts";
import { SETTER_INTENTS } from "../app/lib/leads.ts";
import { GYMS } from "../app/lib/gyms/index.ts";

const A: GymPlannerAnswers = { why: "freedom", job: "desk", timeframe: "now", blocker: "cost", hours: "5_10" };
const DEC = new Date("2026-12-15T12:00:00Z");

test("every answer combination gives a complete plan with no PT Launch Lab wording", () => {
  for (const job of JOB_VALUES) for (const timeframe of TIMEFRAME_VALUES) for (const blocker of BLOCKER_VALUES) for (const hours of HOURS_VALUES) {
    const text = JSON.stringify(gymPlan({ why: "other", job, timeframe, blocker, hours }, "Test Gym", DEC));
    assert.doesNotMatch(text, /undefined|PT Launch Lab|30-minute call|below, and you can/);
  }
});

test("dates match the main planner", () => {
  assert.deepEqual(gymPlan(A, "G", DEC).timeline, { start: "December", qualify: "about 10–12 weeks", qualifyBy: "March 2027" });
  assert.equal(gymPlan({ ...A, timeframe: "researching" }, "G", DEC).timeline.qualifyBy, null);
});

test("heading follows the ad, and only ever shows our own strings", () => {
  assert.equal(gymPlannerHeadline("after30_story", true), "Is becoming a PT worth it after 30?");
  assert.equal(gymPlannerHeadline("fulltime", true), "Is becoming a PT worth it if you work full time?");
  assert.equal(gymPlannerHeadline("worthit", false), "Is becoming a PT actually worth it?");
  assert.equal(gymPlannerHeadline("<b>x</b>", true), "Is 2027 the year you become a PT?");
  assert.equal(gymPlannerHeadline(undefined, false), "Could personal training be your next career?");
});

test("summary uses known answers only", () => {
  assert.equal(gymPlannerSummary(A), "Why: I want more freedom and flexibility | Work now: Office / desk job | Start: Now | Worry: The cost | Study hours: 5–10");
  assert.equal(gymPlannerSummary({ ...A, job: "<script>" }).includes("script"), false);
  assert.equal(gymPlannerSummary(null), "");
});

const lead = (source: string) => ({
  id: "l1", name: "Jane Smith", phone: "07700900123", email: "jane@example.com", question: null, intent: "gym_callback" as const, source,
  pagePath: "/x/plan", gymSlug: "real-gym", extra: { answers: A, consentText: "EVIL" }, utm: {}, referrer: null, isTest: false, isSpam: false,
});

test("a planner lead reaches our call list with its answers and the consent shown, and no PT Launch Lab email list", async () => {
  const seen: URLSearchParams[] = [];
  const fx = makeSideEffects(new Request("https://ptlaunchlab.co.uk/api/lead"), {
    env: { ZAPIER_PHONE_CALLBACK_HOOK: "https://h", MAILERLITE_TOKEN: "t", EMAIL_SERVER_URL: "https://e" },
    fetchImpl: (async (_u: string, i?: RequestInit) => { seen.push(i!.body as URLSearchParams); return new Response(""); }) as unknown as typeof fetch,
    gymLookup: () => ({ gymName: "Real Gym", canonicalPath: "/real" }),
  });
  assert.equal(await fx.zapier("gym_callback", lead(GYM_PLANNER_SOURCE)), "ok");
  assert.match(seen[0].get("topics")!, /^Real Gym PT planner\. Why: /);
  assert.equal(seen[0].get("consent"), `Privacy notice shown: ${gymPlannerConsent("Real Gym")}`);
  assert.equal(await fx.mailerlite("gym_callback", lead(GYM_PLANNER_SOURCE)), "skipped");
  assert.equal(SETTER_INTENTS.has("gym_callback"), false);
  assert.equal(seen.length, 1);
});

test("every gym with a planner has its page, its pictures and links that keep the sale with the gym", () => {
  const withPlanner = Object.entries(GYMS).filter(([, g]) => g.planner);
  assert.ok(withPlanner.length > 0);
  for (const [route, g] of withPlanner) {
    assert.ok(existsSync(new URL(`../app/${route}/plan/page.tsx`, import.meta.url)), route);
    const p = g.planner!;
    for (const src of [p.logo, p.heroImage.src, p.planImage.src, ...p.gallery.map((i) => i.src)])
      assert.ok(existsSync(new URL(`../public${src}`, import.meta.url)), src);
    if (p.metaPixelId !== undefined) assert.match(p.metaPixelId, /^\d{10,20}$/);
  }
  const src = readFileSync(new URL("../app/components/GymPlanner.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(src, /href="\/(enrol|book-call|quiz|career-planner)/);
  assert.match(src, /href=\{`\$\{c\.canonicalPath\}\/enrol`\}/);
  assert.equal(GYM_PLANNER_STEPS.length, 5);
});
