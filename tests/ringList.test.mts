// tests/ringList.test.mts
//
// WHAT THIS PROTECTS (spec docs/ring-list-spec.md)
// - A WhatsApp yes is never a phone yes: only an open call hand-over gives "Ring now".
// - Any failed read hides every contact action (fail closed).
// - Website-only leads are judged on their v2 choice only; no record = no permission.
// - Booked, unsubscribed and do-not-contact people are off the list; totals count before exclusions.
// - Lane order: Ring now → Done → Message → Email → No permission.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildRingList, consentOf, waMeNumber, type RingListInput, type PersonRow } from "../app/lib/ringList/core.ts";

const NOW = new Date("2027-01-01T12:00:00Z");
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString();

function person(over: Partial<PersonRow> = {}): PersonRow {
  return {
    id: "c1", kind: "person", name: "Test Lead", phone: "07700900001", email: "lead@example.com",
    planner_band: "prime", setter_status: "auto", unsubscribed: false, created_at: hoursAgo(5),
    site_lead_id: null, last_inbound_at: null, ...over,
  };
}
function input(over: Partial<RingListInput> = {}): RingListInput {
  return {
    now: NOW, people: [person()], siteLeads: new Map(), identities: new Map(), openHandovers: new Map(),
    bookingsByConsultation: new Map(), bookingsByEmail: new Map(), ownerLastAt: new Map(), ringAskSent: new Set(),
    failedReads: [], ...over,
  };
}
const lane = (inp: RingListInput, id = "c1") => buildRingList(inp).entries.find((e) => e.id === id)?.lane;

test("WhatsApp consent alone gives Message, never Ring now", () => {
  const inp = input({ identities: new Map([["c1", { whatsapp: "opted_in", email: null }]]) });
  assert.equal(lane(inp), "message");
});

test("an open hand-over gives Ring now, with the phone", () => {
  const inp = input({ openHandovers: new Map([["c1", { state: "needs_callum", trigger: "ring_ask", leadWords: "after 6", dueAt: hoursAgo(1) }]]) });
  const e = buildRingList(inp).entries[0];
  assert.equal(e.lane, "ring_now");
  assert.equal(e.phone, "07700900001");
});

test("a closed hand-over does not give Ring now", () => {
  const inp = input({ openHandovers: new Map([["c1", { state: "closed", trigger: "asked", leadWords: null, dueAt: null }]]) });
  assert.equal(lane(inp), "no_permission");
});

test("Ring now beats Done; Done beats Message and Email", () => {
  const ids = new Map([["c1", { whatsapp: "opted_in", email: "opted_in" }]]);
  const owner = new Map([["c1", hoursAgo(2)]]);
  assert.equal(lane(input({ identities: ids, ownerLastAt: owner })), "done");
  assert.equal(lane(input({ identities: ids, ownerLastAt: owner, openHandovers: new Map([["c1", { state: "booking", trigger: "asked", leadWords: null, dueAt: null }]]) })), "ring_now");
  // Done even without any consent (review point 3).
  assert.equal(lane(input({ ownerLastAt: owner })), "done");
});

test("email consent only gives Email with the address and no phone", () => {
  const e = buildRingList(input({ identities: new Map([["c1", { whatsapp: "unknown", email: "opted_in" }]]) })).entries[0];
  assert.equal(e.lane, "email");
  assert.equal(e.email, "lead@example.com");
  assert.equal(e.phone, null);
});

test("no consent gives No permission with no contact details", () => {
  const e = buildRingList(input()).entries[0];
  assert.equal(e.lane, "no_permission");
  assert.equal(e.phone, null);
  assert.equal(e.email, null);
  assert.match(e.note ?? "", /No contact permission recorded/);
});

test("opted_out always wins, and email needs a real address", () => {
  assert.equal(lane(input({ identities: new Map([["c1", { whatsapp: "opted_out", email: null }]]) })), "no_permission");
  const noAddr = input({ people: [person({ email: "whatsapp:447700900001" })], identities: new Map([["c1", { whatsapp: null, email: "opted_in" }]]) });
  assert.equal(lane(noAddr), "no_permission");
});

test("website-only: v2 choice decides; no record means no permission", () => {
  const site = person({ id: "s1", kind: "site_only", planner_band: null, site_lead_id: "L1" });
  const withNo = input({ people: [site], siteLeads: new Map([["L1", { band: "prime", contactConsent: { whatsapp: false, email: false } }]]) });
  assert.equal(lane(withNo, "s1"), "no_permission");
  const oldForm = input({ people: [site], siteLeads: new Map([["L1", { band: "prime", contactConsent: null }]]) });
  assert.equal(lane(oldForm, "s1"), "no_permission");
  const emailYes = input({ people: [site], siteLeads: new Map([["L1", { band: "prime", contactConsent: { whatsapp: false, email: true } }]]) });
  const e = buildRingList(emailYes).entries[0];
  assert.equal(e.lane, "email");
  assert.equal(e.href, "/admin/site-leads/L1");
});

test("website-only rows take their band from the site lead", () => {
  const site = person({ id: "s1", kind: "site_only", planner_band: null, site_lead_id: "L1" });
  const strong = input({ people: [site], siteLeads: new Map([["L1", { band: "strong", contactConsent: null }]]) });
  assert.equal(buildRingList(strong).entries.length, 0);
});

test("any failed read hides every contact action", () => {
  const inp = input({
    failedReads: ["bookings"],
    identities: new Map([["c1", { whatsapp: "opted_in", email: "opted_in" }]]),
    openHandovers: new Map([["c1", { state: "needs_callum", trigger: "asked", leadWords: null, dueAt: null }]]),
  });
  const e = buildRingList(inp).entries[0];
  assert.equal(e.lane, "unchecked");
  assert.equal(e.phone, null);
  assert.equal(e.email, null);
  assert.equal(e.whatsappAllowed, false);
});

test("booked, done, unsubscribed and do-not-contact are excluded; totals count before exclusions", () => {
  const people = [person({ id: "a" }), person({ id: "b", email: "b@example.com" }), person({ id: "c", unsubscribed: true }), person({ id: "d", setter_status: "closed" })];
  const r = buildRingList(input({
    people,
    bookingsByConsultation: new Map([["a", ["booked"]]]),
    bookingsByEmail: new Map([["b@example.com", ["done"]]]),
  }));
  assert.deepEqual(r.entries.map((e) => e.id), []);
  assert.equal(r.totals.inWindow, 4);
  assert.equal(r.totals.withBooking, 2);
});

test("a cancelled booking keeps them on the list with a note", () => {
  const e = buildRingList(input({ bookingsByConsultation: new Map([["c1", ["cancelled"]]]) })).entries[0];
  assert.ok(e);
  assert.equal(e.cancelledBooking, true);
});

test("the 21-day window and the Prime band", () => {
  const r = buildRingList(input({ people: [person({ id: "old", created_at: hoursAgo(22 * 24) }), person({ id: "strong", planner_band: "strong" }), person({ id: "ok" })] }));
  assert.deepEqual(r.entries.map((e) => e.id), ["ok"]);
});

test("Message lane is oldest first and reports the oldest wait", () => {
  const ids = new Map([["x", { whatsapp: "opted_in", email: null }], ["y", { whatsapp: "opted_in", email: null }]]);
  const r = buildRingList(input({ people: [person({ id: "x", created_at: hoursAgo(3) }), person({ id: "y", created_at: hoursAgo(40) })], identities: ids }));
  assert.deepEqual(r.byLane.message.map((e) => e.id), ["y", "x"]);
  assert.equal(r.totals.oldestMessageHours, 40);
});

test("consentOf never reads identities for website-only rows", () => {
  const site = person({ id: "s1", kind: "site_only", site_lead_id: "L1" });
  const inp = input({ people: [site], identities: new Map([["s1", { whatsapp: "opted_in", email: "opted_in" }]]) });
  assert.deepEqual(consentOf(site, inp), { whatsapp: false, email: false });
});

test("website-only with WhatsApp OK but no usable mobile falls back to email, then to a flagged no-permission", () => {
  const site = (phone: string | null, email: string | null) => person({ id: "s1", kind: "site_only", planner_band: null, site_lead_id: "L1", phone, email });
  const both = new Map([["L1", { band: "prime", contactConsent: { whatsapp: true, email: true } }]]);
  assert.equal(lane(input({ people: [site("01977 000000", "lead@example.com")], siteLeads: both }), "s1"), "email");
  const e = buildRingList(input({ people: [site(null, null)], siteLeads: both })).entries[0];
  assert.equal(e.lane, "no_permission");
  assert.match(e.note ?? "", /no usable number or email/);
  assert.equal(lane(input({ people: [site("07700 900001", null)], siteLeads: both }), "s1"), "message");
});

test("waMeNumber", () => {
  assert.equal(waMeNumber("07700 900001"), "447700900001");
  assert.equal(waMeNumber("+44 7700 900001"), "447700900001");
  assert.equal(waMeNumber("01977 123456"), null);
  assert.equal(waMeNumber(null), null);
});
