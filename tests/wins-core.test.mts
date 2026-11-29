// tests/wins-core.test.mts
//
// WHAT THIS PROTECTS (CRM Wins, 29 Nov 2026)
// - Suggestions come from facts, never guesses: a call only with a booking/handover, a payment plan only
//   when the sale isn't paid in full, Black Friday only in the 27-30 Nov window, a source only from tags.
// - Callum's edit is validated against the fixed tag lists; an unknown tag is refused, not dropped.
// - Totals count CONFIRMED wins only, so a suggestion never moves the numbers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildAuto, suggest, sourceFromTouch, validateWinInput, tally } from "../app/lib/wins/core.ts";

const base = { paidAt: "2026-10-10T12:00:00Z", plan: "PIF" as const };

test("no data means no suggestions", () => {
  const s = suggest(base);
  assert.equal(s.source, null);
  assert.deepEqual(s.methods, []);
});

test("booking or handover suggests a call; setter messages suggest WhatsApp; a plan suggests payment plan", () => {
  assert.ok(suggest({ ...base, hasBooking: true }).methods.includes("call"));
  assert.ok(suggest({ ...base, hasHandover: true }).methods.includes("call"));
  assert.ok(suggest({ ...base, setterMessages: 3 }).methods.includes("whatsapp_setter"));
  assert.ok(suggest({ ...base, plan: "deposit" }).methods.includes("payment_plan"));
  assert.ok(suggest({ ...base, plan: "monthly" }).methods.includes("payment_plan"));
  assert.ok(!suggest(base).methods.includes("payment_plan"));
});

test("Black Friday window is 27-30 Nov inclusive", () => {
  assert.ok(suggest({ ...base, paidAt: "2026-11-27T00:00:01Z" }).methods.includes("promo"));
  assert.ok(suggest({ ...base, paidAt: "2026-11-30T23:59:00Z" }).methods.includes("promo"));
  assert.ok(!suggest({ ...base, paidAt: "2026-12-01T00:00:01Z" }).methods.includes("promo"));
  assert.ok(!suggest({ ...base, paidAt: "2026-11-26T23:00:00Z" }).methods.includes("promo"));
  assert.ok(suggest({ ...base, promoCode: "SPRING" }).methods.includes("promo"));
});

test("source comes from first-touch tags (both utm shapes)", () => {
  assert.equal(suggest({ ...base, utm: { fts: "meta", ftm: "paid_social", ftc: "x" } }).source, "meta_ad");
  assert.equal(suggest({ ...base, utm: { fts: "facebook", ftm: "organic" } }).source, "social_organic");
  assert.equal(suggest({ ...base, utm: { source: "youtube", medium: "description", content: "abc" } }).source, "youtube");
  assert.ok(suggest({ ...base, utm: { fts: "youtube" } }).methods.includes("podcast"));
  assert.equal(sourceFromTouch({ source: "linkedin" }), "linkedin");
  assert.equal(sourceFromTouch({ source: "somewhere" }), null);
  assert.equal(suggest({ ...base, gymSlug: "atp" }).source, "partner_gym");
});

test("buildAuto: days from lead to paid, never negative", () => {
  const a = buildAuto({ ...base, leadCreatedAt: "2026-10-01T09:00:00Z" });
  assert.equal(a.daysLeadToPaid, 9);
  assert.equal(buildAuto({ ...base, leadCreatedAt: "2026-10-12T09:00:00Z" }).daysLeadToPaid, 0);
  assert.equal(buildAuto(base).daysLeadToPaid, null);
});

test("validateWinInput accepts known tags and refuses unknown ones", () => {
  const ok = validateWinInput({ source: "meta_ad", barriers: ["money", "time", "money"], methods: ["call"], turningPoint: "  shifts chat  ", confirm: true });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.deepEqual(ok.value.barriers, ["money", "time"]);
    assert.equal(ok.value.turningPoint, "shifts chat");
    assert.equal(ok.value.confirm, true);
  }
  assert.equal(validateWinInput({ barriers: ["moneyy"] }).ok, false);
  assert.equal(validateWinInput({ methods: ["telepathy"] }).ok, false);
  assert.equal(validateWinInput({ source: "tv" }).ok, false);
  assert.equal(validateWinInput(null).ok, false);
  const empty = validateWinInput({});
  assert.equal(empty.ok, true);
  if (empty.ok) assert.equal(empty.value.source, null);
});

test("tally counts confirmed wins only", () => {
  const t = tally([
    { source: "meta_ad", barriers: ["money"], methods: ["call", "payment_plan"], confirmed_at: "2026-11-29", amount_pence: 159900 },
    { source: "meta_ad", barriers: ["money", "time"], methods: ["call"], confirmed_at: "2026-11-29", amount_pence: 60000 },
    { source: "youtube", barriers: ["trust"], methods: ["podcast"], confirmed_at: null, amount_pence: 99900 },
  ]);
  assert.equal(t.confirmed, 2);
  assert.equal(t.unconfirmed, 1);
  assert.equal(t.revenuePence, 219900);
  assert.deepEqual(t.sources.map((x) => [x.key, x.count]), [["meta_ad", 2]]);
  assert.deepEqual(t.barriers.map((x) => [x.key, x.count]), [["money", 2], ["time", 1]]);
  assert.equal(t.methods[0].key, "call");
  assert.equal(t.methods[0].count, 2);
});
