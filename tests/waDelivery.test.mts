import { test } from "node:test";
import assert from "node:assert/strict";
import {
  waDeliveryEnabled, waTemplateReady, deliveryRecord, planSummary, waDeliveryIntakeConsent, waSendPlanView,
  WA_DELIVERY_TEXT, WA_SEND_PLAN_LABEL, WA_SEND_PLAN_HELP, WA_ON_ITS_WAY, NO_MARKETING_TEXT, WA_CONSENT_TEXT, EMAIL_CONSENT_TEXT,
} from "../app/lib/planReview.ts";

const NOW = "2026-12-30T20:00:00.000Z";

test("flags: wa delivery needs booking v2; template-ready needs both", () => {
  assert.equal(waDeliveryEnabled({ PLANNER_WA_DELIVERY: "true" }), false);
  assert.equal(waDeliveryEnabled({ PLANNER_BOOKING_V2: "true", PLANNER_WA_DELIVERY: "true" }), true);
  assert.equal(waDeliveryEnabled({ PLANNER_BOOKING_V2: "true", PLANNER_WA_DELIVERY: "1" }), false);
  assert.equal(waTemplateReady({ PLANNER_BOOKING_V2: "true", PLANNER_WA_TEMPLATE_READY: "true" }), false);
  assert.equal(waTemplateReady({ PLANNER_BOOKING_V2: "true", PLANNER_WA_DELIVERY: "true", PLANNER_WA_TEMPLATE_READY: "true" }), true);
});

test("the delivery wording names PT Launch Lab and WhatsApp, with STOP", () => {
  assert.match(WA_DELIVERY_TEXT, /PT Launch Lab/);
  assert.match(WA_DELIVERY_TEXT, /WhatsApp/);
  assert.match(WA_DELIVERY_TEXT, /STOP/);
});

test("deliveryRecord", () => {
  assert.equal(deliveryRecord(null, NOW), null);
  assert.deepEqual(deliveryRecord("whatsapp", NOW), { channel: "whatsapp", text: WA_DELIVERY_TEXT, at: NOW });
  assert.deepEqual(deliveryRecord("email", NOW), { channel: "email", text: "Email only", at: NOW });
});

test("planSummary uses the timeline the page showed", () => {
  const plan = { timeline: { start: "February 2027", qualify: "About 10–12 weeks", qualifyBy: "May 2027", next: "x" } };
  assert.deepEqual(planSummary(plan, "5_10"), { start: "February 2027", qualifyBy: "May 2027", hours: "5–10 hours" });
});

test("intake consent: WhatsApp marketing yes is unchanged from v2", () => {
  const c = waDeliveryIntakeConsent({ whatsappAt: NOW, emailAt: null }, NOW);
  assert.deepEqual(c, { text: WA_CONSENT_TEXT, at: NOW, channels: { whatsapp: true, email: false } });
});

test("intake consent: email-only marketing yes never allows WhatsApp", () => {
  const c = waDeliveryIntakeConsent({ whatsappAt: null, emailAt: NOW }, NOW);
  assert.deepEqual(c, { text: EMAIL_CONSENT_TEXT, at: NOW, channels: { whatsapp: false, email: true } });
});

test("intake consent: no yes at all is still handed over, with no channel allowed", () => {
  const c = waDeliveryIntakeConsent({ whatsappAt: null, emailAt: null }, NOW);
  assert.deepEqual(c, { text: NO_MARKETING_TEXT, at: NOW, channels: { whatsapp: false, email: false } });
});

test("button view: hidden without the flag or a ref", () => {
  assert.equal(waSendPlanView({ enabled: false, templateReady: false, ref: "PTP-7Q4K8MZD", delivery: null }).show, false);
  assert.equal(waSendPlanView({ enabled: true, templateReady: false, ref: null, delivery: null }).show, false);
});

test("button view: route A by default", () => {
  assert.deepEqual(waSendPlanView({ enabled: true, templateReady: false, ref: "PTP-7Q4K8MZD", delivery: null }),
    { show: true, onItsWay: false, label: WA_SEND_PLAN_LABEL, help: WA_SEND_PLAN_HELP });
});

test("button view: 'on its way' only when route B really sends", () => {
  assert.equal(waSendPlanView({ enabled: true, templateReady: false, ref: "PTP-7Q4K8MZD", delivery: "whatsapp" }).onItsWay, false);
  assert.equal(waSendPlanView({ enabled: true, templateReady: true, ref: "PTP-7Q4K8MZD", delivery: "email" }).onItsWay, false);
  const v = waSendPlanView({ enabled: true, templateReady: true, ref: "PTP-7Q4K8MZD", delivery: "whatsapp" });
  assert.equal(v.onItsWay, true);
  assert.equal(v.help, WA_ON_ITS_WAY);
});

test("copy rules: no 'free', no 'consultation'", () => {
  for (const s of [WA_DELIVERY_TEXT, WA_SEND_PLAN_LABEL, WA_SEND_PLAN_HELP, WA_ON_ITS_WAY]) {
    assert.doesNotMatch(s, /\bfree\b|consultation/i);
  }
});

// ── wiring (source checks, as tests/planReview.test.mts does) ──
import { readFileSync } from "node:fs";
const src = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("wiring: the ref is saved on the lead before the response, and only returned with the flag on", () => {
  const r = src("app/api/career-planner/route.ts");
  const refAt = r.indexOf("const planRef = waOn ?");
  const insertAt = r.indexOf("await insertDirect(");
  const respondAt = r.indexOf("NextResponse.json({ success: true, lead: true, plan, nextToken");
  assert.ok(refAt > 0 && refAt < insertAt && insertAt < respondAt, "ref made, then saved, then returned");
  assert.match(r, /\.\.\.\(planRef \? \{ planRef: planRef\.code \} : \{\}\)/);
  assert.match(r, /planRefExpiresAt: planRef\.expiresAt/);
  assert.match(r, /waOn \? waDeliveryIntakeConsent\(d\.contact, nowIso\) : intakeConsent\(d\.contact\)/);
});

test("wiring: route B's choice only exists with the template-ready flag, and nothing is pre-selected", () => {
  const cp = src("app/career-planner/CareerPlanner.tsx");
  assert.match(cp, /const deliveryChoice = bookingV2 && waDelivery && waTemplateReady;/);
  assert.match(cp, /\{deliveryChoice && \(\s*<fieldset id="cp-delivery"/);
  assert.match(cp, /useState<PlanDelivery \| null>\(null\)/);
  assert.match(cp, /\.\.\.\(deliveryChoice && delivery \? \{ delivery \} : \{\}\)/);
});

test("wiring: the button sits between the timeline and the review block", () => {
  const cp = src("app/career-planner/CareerPlanner.tsx");
  const tl = cp.indexOf('<Block label="Your timeline">');
  const ws = cp.indexOf("{waSend}");
  const nx = cp.indexOf("{next}", ws);
  assert.ok(tl > 0 && tl < ws && ws < nx);
});

test("wiring: page passes the server flags", () => {
  const pg = src("app/career-planner/page.tsx");
  assert.match(pg, /waDelivery=\{waDeliveryEnabled\(\)\} waTemplateReady=\{waTemplateReady\(\)\}/);
});
