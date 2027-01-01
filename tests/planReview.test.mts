// tests/planReview.test.mts
//
// WHAT THIS PROTECTS
// Career Planner booking v2 (spec 2026-12-30-planner-booking-v2-design.md): the
// "PT Plan Review with Callum" copy on the result page, the podcast pick, and the
// flags that keep all of it off until Callum switches it on.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { planReviewCopy, gateWhatNext, bookingV2Enabled, podcastPickEnabled, waStartLabel, LEGACY_GATE_WHAT_NEXT,
  contactConsentFrom, consentRecord, intakeConsent, mailerliteAllowed, WA_CONSENT_TEXT, EMAIL_CONSENT_TEXT,
  singleConsentEnabled, singleContactConsent, waDeliveryIntakeConsent, SINGLE_GATE_WHAT_NEXT } from "../app/lib/planReview.ts";
import { CONSENT_TEXT } from "../app/lib/careerPlannerV2.ts";
import { podcastPick, PICK_EPISODES } from "../app/lib/plannerPodcastPick.ts";
import {
  JOB_VALUES, BLOCKER_VALUES, HOURS_VALUES, GOAL_VALUES, TIMEFRAME_VALUES, bandFor, computeCareerPlanV2,
  type PlannerAnswers,
} from "../app/lib/careerPlannerV2.ts";

const src = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

const BASE: PlannerAnswers = {
  why: "outgrown_job", job: "desk", goal: "part_time", timeframe: "30_days", blocker: "time", blockerNote: null,
  hours: "5_10", training: "regular", region: "London", town: "Leeds", payment: "monthly",
};

// Copy rules: no income/earnings claims, no money amounts, no evening/weekend promise
// (calls are weekdays only), no fake urgency.
const BANNED = /£|\bearn|income|salary|money|evening|weekend|saturday|sunday|tonight|hurry|limited|only \d+ (left|spaces)|spaces left|guarantee/i;

function allCombos(): PlannerAnswers[] {
  const out: PlannerAnswers[] = [];
  for (const job of JOB_VALUES) for (const blocker of BLOCKER_VALUES) for (const hours of HOURS_VALUES)
    for (const goal of GOAL_VALUES) for (const timeframe of TIMEFRAME_VALUES)
      out.push({ ...BASE, job, blocker, hours, goal, timeframe });
  return out;
}

test("flags: only the exact string \"true\" switches v2 or the pick on", () => {
  for (const v of [undefined, "", "1", "TRUE", "yes", "false", " true"]) {
    assert.equal(bookingV2Enabled({ PLANNER_BOOKING_V2: v }), false, String(v));
  }
  assert.equal(bookingV2Enabled({ PLANNER_BOOKING_V2: "true" }), true);
  // The pick needs both flags.
  assert.equal(podcastPickEnabled({ PLANNER_PODCAST_PICK: "true" }), false);
  assert.equal(podcastPickEnabled({ PLANNER_BOOKING_V2: "true" }), false);
  assert.equal(podcastPickEnabled({ PLANNER_BOOKING_V2: "true", PLANNER_PODCAST_PICK: "true" }), true);
});

test("prime: plan review heading, the three call items, and the small links", () => {
  const c = planReviewCopy(BASE, "prime");
  assert.equal(c.heading, "Your next step: a 30-minute PT Plan Review with Callum");
  assert.equal(c.intro, "You said you'd like to start in the next month. On a short phone call, Callum goes through this plan with you, so you finish with a start date and a study routine that fits around your office job.");
  assert.deepEqual(c.items, [
    "Your start date and a weekly routine for 5–10 hours of study",
    "Fitting study around your working week",
    "The course, the fees and what happens next. No obligation to enrol.",
  ]);
  assert.equal(c.primary, "book");
  assert.deepEqual(c.links.map((l) => l.kind), ["whatsapp", "start"]);
  assert.equal(c.links[0].text, "Rather message? Ask us on WhatsApp");
  assert.equal(c.links[1].text, "Already decided? Enrol online");
});

test("prime with a cost worry: the fees are on the list once, not twice", () => {
  const c = planReviewCopy({ ...BASE, blocker: "cost" }, "prime");
  assert.deepEqual(c.items.slice(1), ["The fees and payment options", "The course and what happens next. No obligation to enrol."]);
});

test("strong: fits-around-your-life copy and a goal route line", () => {
  const a = { ...BASE, timeframe: "1_3_months" as const, job: "health" as const, blocker: "clients" as const, goal: "full_time" as const };
  const c = planReviewCopy(a, "strong");
  assert.equal(c.heading, "See how this fits around your life");
  assert.equal(c.intro, "You're thinking about starting in the next few months. A 30-minute PT Plan Review with Callum is the easiest way to work out what you'd need to put in place first.");
  assert.deepEqual(c.items, ["How studying fits around your shifts", "How you'd find your first clients", "A realistic route towards full-time work as a PT"]);
  assert.equal(c.primary, "book");
  assert.deepEqual(c.links.map((l) => l.text), ["Prefer to message? Ask us on WhatsApp", "Ready now? Enrol online"]);
});

test("nurture: WhatsApp stays first, the call is a soft link", () => {
  const c = planReviewCopy({ ...BASE, timeframe: "researching" }, "nurture");
  assert.equal(c.primary, "whatsapp");
  assert.equal(c.heading, "No rush. Ask us anything.");
  assert.equal(c.primaryLabel, "Ask a question on WhatsApp");
  assert.deepEqual(c.links.map((l) => l.kind), ["book", "start"]);
  assert.equal(c.links[0].text, "Or book a 30-minute PT Plan Review with Callum when you're ready");
});

test("every answer combination, every band: copy is complete and follows the copy rules", () => {
  for (const a of allCombos()) {
    const band = bandFor(a);
    const c = planReviewCopy(a, band);
    const all = [c.heading, c.intro, c.primaryLabel, ...c.items, ...c.links.map((l) => l.text)].join(" | ");
    assert.doesNotMatch(all, /undefined|null|\{|\}/, all);
    assert.doesNotMatch(all, BANNED, all);
    assert.ok(c.heading.length > 5 && c.primaryLabel.length > 5);
  }
});

test("gate line: v2 puts the next move with them; legacy text unchanged when off", () => {
  assert.equal(gateWhatNext(true), "What happens next: you'll see your plan straight away and we'll email you a copy. If you'd like to talk it through, you can pick a time with Callum on the next screen.");
  assert.doesNotMatch(gateWhatNext(true), /WhatsApp/, "v2 only WhatsApps people who opted in, so the gate must not promise it");
  assert.equal(gateWhatNext(false), LEGACY_GATE_WHAT_NEXT);
  assert.match(LEGACY_GATE_WHAT_NEXT, /someone from our team will WhatsApp you/);
  assert.doesNotMatch(gateWhatNext(true), BANNED);
});

test("WhatsApp start label: the plan's start month, never the 'whenever' line", () => {
  const now = new Date("2026-12-30T12:00:00Z");
  assert.equal(waStartLabel(computeCareerPlanV2({ ...BASE, timeframe: "30_days" }, now)), "January");
  assert.equal(waStartLabel(computeCareerPlanV2({ ...BASE, timeframe: "researching" }, now)), null);
});

test("podcast pick: worry first, then job, then goal, with the rule recorded", () => {
  assert.deepEqual([podcastPick({ ...BASE, blocker: "time" }).episode.ep, podcastPick({ ...BASE, blocker: "time" }).rule], [42, "worry"]);
  assert.equal(podcastPick({ ...BASE, blocker: "confidence" }).episode.ep, 42);
  assert.equal(podcastPick({ ...BASE, blocker: "clients" }).episode.ep, 43);
  assert.equal(podcastPick({ ...BASE, blocker: "where_to_start" }).episode.ep, 12);
  // cost and "other" fall through to the job
  assert.deepEqual([podcastPick({ ...BASE, blocker: "cost", job: "health" }).episode.ep, podcastPick({ ...BASE, blocker: "cost", job: "health" }).rule], [28, "job"]);
  assert.equal(podcastPick({ ...BASE, blocker: "other", job: "forces" }).episode.ep, 31);
  assert.equal(podcastPick({ ...BASE, blocker: "cost", job: "desk" }).episode.ep, 12);
  // ... then the goal
  const g = podcastPick({ ...BASE, blocker: "cost", job: "trades", goal: "full_time" });
  assert.deepEqual([g.episode.ep, g.rule], [8, "goal"]);
  for (const goal of ["part_time", "side_income", "alongside"] as const) assert.equal(podcastPick({ ...BASE, blocker: "cost", job: "retail", goal }).episode.ep, 43);
  assert.equal(podcastPick({ ...BASE, blocker: "cost", job: "retail", goal: "not_sure" }).episode.ep, 12);
});

test("podcast pick: episode 7 and the excluded episodes are never picked; links are plain YouTube watch URLs", () => {
  const picked = new Set<number>();
  for (const a of allCombos()) {
    const p = podcastPick(a);
    picked.add(p.episode.ep);
    assert.match(p.url, /^https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]{11}$/, "no timestamp until it is checked");
    assert.doesNotMatch(p.reason, BANNED, p.reason);
  }
  assert.ok(!picked.has(7));
  assert.deepEqual([...picked].sort((x, y) => x - y), [8, 12, 28, 31, 42, 43]);
  for (const e of Object.values(PICK_EPISODES)) {
    assert.doesNotMatch(e.slug, /46-stone|addict|charge|money|worth-it|brutal/);
  }
});

test("podcast pick ids match the episode list on /podcast", () => {
  const page = src("app/podcast/page.tsx");
  for (const e of Object.values(PICK_EPISODES)) {
    assert.ok(page.includes(`id: "${e.id}",\n    slug: "${e.slug}",\n    ep: ${e.ep},`), `${e.slug} must match /podcast`);
  }
});

test("wiring: v2 flag read on the server page; flag off keeps the 'results' phase with NextStep; v2 uses 'review'", () => {
  const page = src("app/career-planner/page.tsx");
  assert.match(page, /bookingV2=\{bookingV2Enabled\(\)\}/);
  const cp = src("app/career-planner/CareerPlanner.tsx");
  assert.match(cp, /setPhase\(bookingV2 \? "review" : "results"\)/);
  assert.match(cp, /\{phase === "results" && plan && \(\n\s*<Results [^\n]*\n\s*next=\{<NextStep /, "the current next step stays for flag-off");
  assert.match(cp, /\{phase === "review" && plan && /);
  assert.match(cp, /<PlanReview /);
  assert.match(cp, /const pick = plan\.pick \?\? null;/, "the pick comes from the server");
  assert.doesNotMatch(cp, /NEXT_PUBLIC_PLANNER/);
  // The pick is only put on the plan when both flags are on.
  const route = src("app/api/career-planner/route.ts");
  assert.match(route, /if \(podcastPickEnabled\(\)\) plan\.pick = podcastPick\(d\.answers\);/);
});

test("wiring: BookingFlow keeps onBooked and adds quick picks and onPick; other callers unchanged", () => {
  const b = src("app/book/BookingFlow.tsx");
  assert.match(b, /onBooked\?: \(r: \{ label: string \}\) => void/);
  assert.match(b, /quick\?: number/);
  assert.match(b, /onPick\?: \(\) => void/);
  assert.match(b, /\/api\/booking\/slots\?type=\$\{callType\}/);
});

test("wiring: plan review records 'book' on the first time tap, not on view", () => {
  const r = src("app/career-planner/PlanReview.tsx");
  assert.match(r, /onPick=\{/);
  assert.match(r, /record\(\{ nextStep: "book" \}\)/);
  assert.match(r, /review_seen/);
  assert.match(r, /IntersectionObserver/);
  // nothing records a step from an effect
  const effects = r.split("useEffect(").slice(1).map((s) => s.slice(0, 400));
  for (const e of effects) assert.doesNotMatch(e, /record\(|recordNow\(/);
});

const NOW = "2026-12-30T12:00:00.000Z";

test("consent v2: only a literal true is a yes, per channel", () => {
  assert.deepEqual(contactConsentFrom(undefined, NOW), { whatsappAt: null, emailAt: null });
  assert.deepEqual(contactConsentFrom({ whatsapp: "true", email: 1 }, NOW), { whatsappAt: null, emailAt: null });
  assert.deepEqual(contactConsentFrom({ whatsapp: true }, NOW), { whatsappAt: NOW, emailAt: null });
  assert.deepEqual(contactConsentFrom({ email: true }, NOW), { whatsappAt: null, emailAt: NOW });
});

test("consent v2: no WhatsApp yes means no setter hand-off; channels tell the setter about email", () => {
  assert.equal(intakeConsent({ whatsappAt: null, emailAt: NOW }), null);
  assert.equal(intakeConsent({ whatsappAt: null, emailAt: null }), null);
  assert.deepEqual(intakeConsent({ whatsappAt: NOW, emailAt: null }), { text: WA_CONSENT_TEXT, at: NOW, channels: { whatsapp: true, email: false } });
  assert.deepEqual(intakeConsent({ whatsappAt: NOW, emailAt: NOW })?.channels, { whatsapp: true, email: true });
});

test("consent v2: MailerLite only with an email yes; the record keeps each wording and time", () => {
  assert.equal(mailerliteAllowed({ whatsappAt: NOW, emailAt: null }), false);
  assert.equal(mailerliteAllowed({ whatsappAt: null, emailAt: NOW }), true);
  assert.deepEqual(consentRecord({ whatsappAt: NOW, emailAt: null }), { whatsapp: { text: WA_CONSENT_TEXT, at: NOW }, email: null });
});

test("consent v2: the two boxes are separate channels; the old bundled wording is unchanged for flag-off", () => {
  assert.match(WA_CONSENT_TEXT, /WhatsApp or text/);
  assert.doesNotMatch(WA_CONSENT_TEXT, /email|call/i);
  assert.match(EMAIL_CONSENT_TEXT, /email/);
  assert.doesNotMatch(EMAIL_CONSENT_TEXT, /WhatsApp|text me|call/i);
  assert.equal(CONSENT_TEXT, "OK for PT Launch Lab to email, WhatsApp, text or call me about my plan and the course. I can unsubscribe or reply STOP any time.");
});

test("wiring: separate mode has two optional unticked boxes; otherwise the one box is required", () => {
  const cp = src("app/career-planner/CareerPlanner.tsx");
  assert.match(cp, /id="cp-consent-wa"/);
  assert.match(cp, /id="cp-consent-email"/);
  assert.match(cp, /const separateBoxes = bookingV2 && !singleConsent;/);
  assert.match(cp, /if \(!separateBoxes && !lead\.consent\)/, "the required tick applies unless the two boxes are shown");
  assert.match(cp, /separateBoxes \? \{ contact: \{ whatsapp: lead\.wa, email: lead\.emailOk \} \} : \{ consent: lead\.consent \}/);
  assert.match(cp, /\{separateBoxes \? \(\n\s*<fieldset/, "the two boxes render only in separate mode");
  assert.match(src("app/career-planner/page.tsx"), /singleConsent=\{singleConsentEnabled\(\)\}/);
  const v = src("app/lib/security/validate.ts");
  assert.match(v, /consent: z\.literal\(true\)/, "flag-off schema still requires the tick");
  assert.match(v, /if \(opts\.v2 && opts\.single && shape\.consent !== true && shape\.contact === undefined\) \{\n\s*return \{ ok: false, silent: false, status: 400, error: "Please tick the box/, "single mode requires the tick server-side");
  assert.match(v, /if \(shape\.consent === true\) return \{ consentAt: nowIso, contact: singleContactConsent\(nowIso\) \};/, "the bundled box records yes to both, in either mode");
  assert.match(v, /const contact = contactConsentFrom\(shape\.contact, nowIso\);/, "a two-box payload keeps its own choices, in either mode (page open across a deploy)");
  const fn = v.slice(v.indexOf("export function validateCareerPlannerV2"));
  assert.ok(fn.indexOf("shape.consent !== true") < fn.indexOf("const secCheck = sec(raw)"), "the tick check runs before anything is accepted");
  const r = src("app/api/career-planner/route.ts");
  assert.match(r, /validateCareerPlannerV2\(raw, \{ v2, deliveryChoice: waB, single: singleConsentEnabled\(\) \}\)/);
  assert.match(r, /intakeConsent\(d\.contact\)/);
  assert.match(r, /mailerliteAllowed\(d\.contact\)/);
});

test("PlanReview: the WhatsApp write goes through the ordered queue, so it lands after a 'book' write", () => {
  const s = src("app/career-planner/PlanReview.tsx");
  assert.match(s, /record\(\{ nextStep: "whatsapp", eventId \}\)/);
  assert.doesNotMatch(s, /recordNow\(\{ nextStep: "whatsapp"/);
});

test("single consent: on by default under booking v2; PLANNER_SEPARATE_CONSENT=true brings back the two boxes", () => {
  assert.equal(singleConsentEnabled({ PLANNER_BOOKING_V2: "true" }), true);
  assert.equal(singleConsentEnabled({ PLANNER_BOOKING_V2: "true", PLANNER_SEPARATE_CONSENT: "true" }), false);
  assert.equal(singleConsentEnabled({ PLANNER_BOOKING_V2: "true", PLANNER_SEPARATE_CONSENT: "yes" }), true, "only the literal true switches it");
  assert.equal(singleConsentEnabled({}), false, "flag off: the legacy form, which already has the one box");
});

test("single consent: yes to both channels, recorded against the wording the lead saw", () => {
  const at = "2027-01-02T10:00:00.000Z";
  const c = singleContactConsent(at);
  assert.deepEqual(c, { whatsappAt: at, emailAt: at, single: true });
  assert.deepEqual(consentRecord(c), { whatsapp: { text: CONSENT_TEXT, at }, email: { text: CONSENT_TEXT, at } });
  assert.deepEqual(intakeConsent(c), { text: CONSENT_TEXT, at, channels: { whatsapp: true, email: true } }, "handed to the setter, who opens on WhatsApp");
  assert.deepEqual(waDeliveryIntakeConsent(c, at), { text: CONSENT_TEXT, at, channels: { whatsapp: true, email: true } });
  assert.equal(mailerliteAllowed(c), true);
});

test("separate consent is unchanged: each box keeps its own wording", () => {
  const at = "2027-01-02T10:00:00.000Z";
  const c = contactConsentFrom({ whatsapp: false, email: true }, at);
  assert.equal(c.single, undefined);
  assert.deepEqual(consentRecord(c), { whatsapp: null, email: { text: EMAIL_CONSENT_TEXT, at } });
  assert.equal(intakeConsent(c), null);
  assert.equal(waDeliveryIntakeConsent(c, at).channels.whatsapp, false);
  assert.equal(consentRecord(contactConsentFrom({ whatsapp: true }, at)).whatsapp?.text, WA_CONSENT_TEXT);
});

test("single consent gate text tells the lead a WhatsApp is coming, within the copy rules", () => {
  assert.equal(gateWhatNext(true, true), SINGLE_GATE_WHAT_NEXT);
  assert.match(SINGLE_GATE_WHAT_NEXT, /WhatsApp you/);
  assert.doesNotMatch(SINGLE_GATE_WHAT_NEXT, BANNED);
  assert.doesNotMatch(SINGLE_GATE_WHAT_NEXT, /\u2014/, "no em dashes");
  assert.equal(gateWhatNext(true), gateWhatNext(true, false), "separate mode keeps its text");
});
