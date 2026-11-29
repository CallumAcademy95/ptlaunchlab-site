// tests/booking-validate.test.mts
//
// WHAT THIS PROTECTS
// - The public booking POST only accepts a known call type, an aligned future
//   instant, a real name/email/UK mobile, and the call type's own questions
//   (required ones present; multi-choice answers only from the list).
// - Callum's hours: HH:MM blocks, start before end, no midnight crossing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { validateBookingInput, normaliseUkPhone, validateRules, rulesFromRow, markRefusal } from "../app/lib/booking/validate.ts";

const good = {
  type: "consultation", startIso: "2026-10-21T13:30:00.000Z", name: "Mark Ryan", email: "Mark@Example.com",
  phone: "07700 900123", answers: { why: "Love training people", source: "Instagram" },
};

test("accepts a good consultation booking and normalises email/phone", () => {
  const r = validateBookingInput(good);
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.equal(r.value.email, "mark@example.com");
    assert.equal(r.value.phone, "+447700900123");
    assert.equal(r.value.callType, "consultation");
    assert.equal(r.value.t, null);
  }
});
test("rejects unknown type, missing required answer, bad email, bad phone, unaligned time", () => {
  assert.equal(validateBookingInput({ ...good, type: "webinar" }).ok, false);
  assert.equal(validateBookingInput({ ...good, answers: { why: "x" } }).ok, false);
  assert.equal(validateBookingInput({ ...good, email: "nope" }).ok, false);
  assert.equal(validateBookingInput({ ...good, phone: "123" }).ok, false);
  assert.equal(validateBookingInput({ ...good, startIso: "2026-10-21T13:31:00.000Z" }).ok, false);
});
test("gym multi-choice only allows listed choices", () => {
  const g = { ...good, type: "gym_partner", answers: { gym: "Iron Gym", interests: ["Hosting Learners"] } };
  assert.equal(validateBookingInput(g).ok, true);
  assert.equal(validateBookingInput({ ...g, answers: { gym: "Iron Gym", interests: ["Free money"] } }).ok, false);
});
test("UK phone normalisation", () => {
  assert.equal(normaliseUkPhone("07700 900123"), "+447700900123");
  assert.equal(normaliseUkPhone("+44 7700 900123"), "+447700900123");
  assert.equal(normaliseUkPhone("447700900123"), "+447700900123");
  assert.equal(normaliseUkPhone("12345"), null);
});
test("rules: valid blocks pass, bad ones fail", () => {
  const ok = { weeklyHours: { "1": [{ start: "09:30", end: "12:00" }] }, daysOff: [{ from: "2026-12-24", to: "2026-12-27" }], minNoticeMinutes: 240, horizonDays: 14, bufferMinutes: 15, maxPerDay: null };
  assert.equal(validateRules(ok).ok, true);
  assert.equal(validateRules({ ...ok, weeklyHours: { "1": [{ start: "12:00", end: "09:00" }] } }).ok, false);
  assert.equal(validateRules({ ...ok, weeklyHours: { "1": [{ start: "9:30", end: "12:00" }] } }).ok, false);
  assert.equal(validateRules({ ...ok, weeklyHours: { "7": [] } }).ok, false);
  assert.equal(validateRules({ ...ok, daysOff: [{ from: "2026-12-27", to: "2026-12-24" }] }).ok, false);
});
test("rulesFromRow gives safe defaults", () => {
  const r = rulesFromRow(null);
  assert.deepEqual(r, { weeklyHours: {}, daysOff: [], minNoticeMinutes: 240, horizonDays: 14, bufferMinutes: 15, maxPerDay: null });
});
test("UK phone with (0) trunk prefix after +44 normalises to dialable E.164", () => {
  assert.equal(normaliseUkPhone("+44 (0)7700 900123"), "+447700900123");
});
test("hostile long email is rejected quickly (length checked before regex)", () => {
  const started = performance.now();
  const r = validateBookingInput({ ...good, email: "a@" + ".".repeat(50000) });
  const elapsed = performance.now() - started;
  assert.equal(r.ok, false);
  assert.ok(elapsed < 200, `took ${elapsed.toFixed(1)} ms`);
});
test("phone string longer than 40 characters is rejected", () => {
  assert.equal(validateBookingInput({ ...good, phone: "07700900123" + " ".repeat(31) + "x" }).ok, false);
  assert.equal(validateBookingInput({ ...good, phone: "0".repeat(41) }).ok, false);
});

test("markRefusal: a call can't be marked done/no-show before it starts", () => {
  const start = "2026-10-21T13:30:00.000Z";
  assert.equal(markRefusal(start, Date.parse(start) - 60_000), "This call hasn't started yet.");
  assert.equal(markRefusal(start, Date.parse(start)), null);
  assert.equal(markRefusal(start, Date.parse(start) + 3600_000), null);
  assert.equal(markRefusal("not a date", Date.parse(start)), "This call hasn't started yet.");
});

// WHAT THIS PROTECTS (29 Nov): a direct calendar booking keeps where the booker came from
// (first/last-touch utm) so it can be stored in crm_bookings.utm; junk keys and oversized
// values are dropped, and a booking without attribution still validates.
test("carries sanitised attribution and drops unknown keys", () => {
  const r = validateBookingInput({ ...good, attribution: { fts: "youtube", ftm: "description", ftc: "podcast", ftco: "41zBjE7HixE", ltco: "x".repeat(500), evil: "<script>" } });
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.equal(r.value.attribution.fts, "youtube");
    assert.equal(r.value.attribution.ftco, "41zBjE7HixE");
    assert.equal(r.value.attribution.ltco?.length, 120);
    assert.equal("evil" in r.value.attribution, false);
  }
});
test("no attribution sent still books, with an empty object", () => {
  const r = validateBookingInput(good);
  assert.equal(r.ok, true);
  if (r.ok) assert.deepEqual(r.value.attribution, {});
  const bad = validateBookingInput({ ...good, attribution: "not-an-object" });
  assert.equal(bad.ok, true);
  if (bad.ok) assert.deepEqual(bad.value.attribution, {});
});
