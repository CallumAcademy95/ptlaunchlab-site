// tests/planEmailBookingPrefill.test.mts
//
// WHAT THIS PROTECTS
// The plan email's "Book your PT Plan Review" button used to open the generic
// /book-call page, so the lead typed their name, email and phone again. It now
// opens /book/consultation with a signed, expiring link token that names only
// the planner lead (opaque id, no PII in the URL); the booking page prefills
// from that lead. A planner token must never be used as a consultation id.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { signLinkToken, verifyLinkToken, plannerLeadRef, parseLinkLead, consultationIdFromLink, PLAN_EMAIL_LINK_TTL_MS } from "../app/lib/booking/tokens.ts";
import { loadPrefillFrom, type PrefillReader } from "../app/lib/booking/prefill.ts";
import { buildCareerPlanEmail, planEmailBookUrl } from "../app/lib/careerPlannerEmail.ts";
import { computeCareerPlanV2 } from "../app/lib/careerPlannerV2.ts";

const SECRET = randomBytes(16).toString("hex"); // fresh per run
const OTHER = randomBytes(16).toString("hex");
const LEAD = "f3897ccf-a552-4134-8b22-ade888e28033";
const src = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const plan = computeCareerPlanV2({ why: "outgrown_job", job: "desk", goal: "part_time", timeframe: "30_days",
  blocker: "clients", blockerNote: null, hours: "5_10", training: "regular", region: "Leeds" as never, town: "Leeds", payment: "monthly" },
  new Date("2026-12-31T12:00:00Z"));

test("planner lead refs round-trip; a bare id is still a consultation", () => {
  assert.deepEqual(parseLinkLead(plannerLeadRef(LEAD)), { kind: "planner", id: LEAD });
  assert.deepEqual(parseLinkLead(LEAD), { kind: "consultation", id: LEAD });
  assert.equal(parseLinkLead("lead:"), null, "an empty planner id is refused");
  assert.equal(parseLinkLead("lead:not-a-uuid"), null);
});

test("a planner link token verifies with the same format the setter uses, and expires", () => {
  const now = Date.parse("2026-12-31T12:00:00Z");
  const t = signLinkToken({ leadId: plannerLeadRef(LEAD), callType: "consultation", expMs: now + PLAN_EMAIL_LINK_TTL_MS }, SECRET);
  assert.deepEqual(verifyLinkToken(t, SECRET, now), { leadId: plannerLeadRef(LEAD), callType: "consultation" });
  assert.equal(verifyLinkToken(t, SECRET, now + PLAN_EMAIL_LINK_TTL_MS + 1), null);
  assert.equal(PLAN_EMAIL_LINK_TTL_MS, 14 * 24 * 60 * 60 * 1000);
  assert.equal(verifyLinkToken(t, OTHER, now), null, "a token signed with another secret is refused");
  assert.equal(verifyLinkToken(t.slice(0, -2) + (t.endsWith("AA") ? "BB" : "AA"), SECRET, now), null, "a tampered token is refused");
});

test("planEmailBookUrl: the booking page with the token and the email UTM, nothing personal", () => {
  const u = new URL(planEmailBookUrl("TOKEN.SIG"));
  assert.equal(u.origin + u.pathname, "https://ptlaunchlab.co.uk/book/consultation");
  assert.equal(u.searchParams.get("t"), "TOKEN.SIG");
  assert.equal(u.searchParams.get("utm_campaign"), "career_planner_v2");
  assert.doesNotMatch(u.href, /@|%40/);
});

test("the email's call button uses the prefilled link when given, the old page otherwise", () => {
  const url = planEmailBookUrl("TOKEN.SIG");
  const withLink = buildCareerPlanEmail("Sam", plan, new Date("2026-12-31T12:00:00Z"), undefined, true, url);
  assert.ok(withLink.html.includes(`href="${url.replace(/&/g, "&amp;")}"`) || withLink.html.includes(`href="${url}"`));
  assert.ok(withLink.text.includes(url));
  assert.doesNotMatch(withLink.html, /book-call\?/);
  const without = buildCareerPlanEmail("Sam", plan, new Date("2026-12-31T12:00:00Z"), undefined, true);
  assert.match(without.html, /https:\/\/ptlaunchlab\.co\.uk\/book-call\?utm_source=email/);
  assert.match(without.text, /https:\/\/ptlaunchlab\.co\.uk\/book-call\?utm_source=email/);
  assert.doesNotMatch(without.text, /book\/consultation/);
});

test("wiring: the submit route signs a planner link for the email; booking never treats it as a consultation", () => {
  const r = src("app/api/career-planner/route.ts");
  assert.match(r, /plannerLeadRef\(leadId\)/);
  assert.match(r, /PLAN_EMAIL_LINK_TTL_MS/);
  assert.match(r, /buildCareerPlanEmail\(d\.firstName, plan, undefined, undefined, undefined, bookUrl\)/);
  assert.match(r, /bookUrl\s*=\s*leadId && linkSecret\s*\?/, "no secret or no lead id: the email keeps the old link");
  const b = src("app/api/booking/route.ts");
  assert.match(b, /const consultationId = consultationIdFromLink\(tok, v\.value\.callType\);/);
  const data = src("app/lib/booking/data.ts");
  assert.match(data, /plannerLead: async \(id\) => \(await db\(\)\.from\("leads"\)\.select\("name, email, phone, extra"\)\.eq\("id", id\)\.eq\("source", "career-planner"\)/,
    "the planner reader only ever returns a Career Planner lead");
});

test("booking: only a setter link becomes a consultation id; a planner link never does", () => {
  const ref = plannerLeadRef(LEAD);
  assert.equal(consultationIdFromLink({ leadId: ref, callType: "consultation" }, "consultation"), null);
  assert.equal(consultationIdFromLink({ leadId: "lead:not-a-uuid", callType: "consultation" }, "consultation"), null);
  assert.equal(consultationIdFromLink({ leadId: LEAD, callType: "consultation" }, "consultation"), LEAD, "setter links unchanged");
  assert.equal(consultationIdFromLink({ leadId: LEAD, callType: "consultation" }, "discovery"), null, "call type must match");
  assert.equal(consultationIdFromLink(null, "consultation"), null);
});

// A fake reader that records every lookup, so a test can prove which table was asked.
function fakeReader(rows: { planner?: Record<string, unknown>; consultation?: Record<string, unknown> }) {
  const calls: string[] = [];
  const reader: PrefillReader = {
    plannerLead: async (id) => { calls.push(`planner:${id}`); return (rows.planner as never) ?? null; },
    consultation: async (id) => { calls.push(`consultation:${id}`); return (rows.consultation as never) ?? null; },
  };
  return { reader, calls };
}

test("prefill: a planner ref reads only the planner lead, and fills name, email, phone", async () => {
  const { reader, calls } = fakeReader({
    planner: { name: "Sam Test", email: "sam@example.com", phone: "PHONE-A", extra: { answers: { why: "outgrown_job", blocker: "clients" } } },
    consultation: { name: "WRONG", email: "wrong@example.com", phone: null, booking_prefill: {} },
  });
  const p = await loadPrefillFrom(reader, plannerLeadRef(LEAD));
  assert.deepEqual(calls, [`planner:${LEAD}`], "never a consultation lookup for a planner ref");
  assert.equal(p.name, "Sam Test");
  assert.equal(p.email, "sam@example.com");
  assert.equal(p.phone, "PHONE-A");
  assert.equal(p.answers.source, "Career Planner");
  assert.match(p.answers.why, /Biggest worry/);
});

test("prefill: a planner lead the reader refuses (not a planner row) gives an empty form", async () => {
  const { reader, calls } = fakeReader({ consultation: { name: "WRONG", email: "wrong@example.com", phone: null, booking_prefill: {} } });
  const p = await loadPrefillFrom(reader, plannerLeadRef(LEAD));
  assert.deepEqual(calls, [`planner:${LEAD}`]);
  assert.deepEqual(p, { name: null, email: null, phone: null, answers: {} });
});

test("prefill: a malformed planner ref looks nothing up", async () => {
  const { reader, calls } = fakeReader({ planner: { name: "X", email: "x@example.com", phone: null, extra: {} } });
  assert.deepEqual(await loadPrefillFrom(reader, "lead:../etc"), { name: null, email: null, phone: null, answers: {} });
  assert.deepEqual(calls, []);
});

test("prefill: setter links still read the consultation as before", async () => {
  const { reader, calls } = fakeReader({ consultation: { name: "Alex", email: "alex@example.com", phone: null, booking_prefill: { phone: "PHONE-B", goal: "x", n: 3 } } });
  const p = await loadPrefillFrom(reader, LEAD);
  assert.deepEqual(calls, [`consultation:${LEAD}`]);
  assert.deepEqual(p, { name: "Alex", email: "alex@example.com", phone: "PHONE-B", answers: { goal: "x" } });
});
