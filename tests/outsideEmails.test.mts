// tests/outsideEmails.test.mts
//
// WHAT THIS PROTECTS
//
// The CRM drawer's "Emails outside the setter" card (app/lib/outsideEmails.ts):
//   - the plan email's send result becomes a recorded status, and a Resend
//     error that comes back WITHOUT throwing is a failure, not a success
//   - Resend's last_event becomes a label that never claims "delivered" early
//   - MailerLite's subscriber answer becomes one honest line
//   - the "setter won't start this" note shows only when it is true

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  planEmailRecord,
  resendEventLabel,
  outsideEmailItems,
  mailerliteLine,
  setterWillNotStart,
} from "../app/lib/outsideEmails.ts";

const NOW = "2027-01-02T10:00:00.000Z";

test("a send with an id is recorded as ok with that id", () => {
  assert.deepEqual(planEmailRecord({ data: { id: "em_1" }, error: null }, undefined, NOW), { status: "ok", id: "em_1", at: NOW });
});

test("a Resend error returned (not thrown) is a failure", () => {
  const r = planEmailRecord({ data: null, error: { message: "domain not verified", name: "validation_error" } }, undefined, NOW);
  assert.equal(r.status, "failed: domain not verified");
  assert.equal(r.id, null);
});

test("a thrown error is a failure", () => {
  const r = planEmailRecord(null, new Error("network down"), NOW);
  assert.match(r.status, /^failed: .*network down/);
});

test("no id and no error is still a failure: nothing proves it was accepted", () => {
  assert.equal(planEmailRecord({ data: null, error: null }, undefined, NOW).status, "failed: no email id returned");
});

test("a long error is cut to 200 characters", () => {
  const r = planEmailRecord({ data: null, error: { message: "x".repeat(500) } }, undefined, NOW);
  assert.ok(r.status.length <= 200);
});

test("Resend events map to labels; only delivered/opened/clicked are green", () => {
  assert.deepEqual(resendEventLabel("delivered"), { label: "Delivered", tone: "green" });
  assert.deepEqual(resendEventLabel("opened"), { label: "Opened", tone: "green" });
  assert.deepEqual(resendEventLabel("clicked"), { label: "Clicked a link", tone: "green" });
  assert.equal(resendEventLabel("bounced").tone, "red");
  assert.equal(resendEventLabel("complained").tone, "red");
  assert.equal(resendEventLabel("suppressed").tone, "red");
  assert.equal(resendEventLabel("sent").tone, "amber");
  assert.equal(resendEventLabel("delivery_delayed").tone, "amber");
  assert.deepEqual(resendEventLabel(null), { label: "Accepted, delivery not checked", tone: "neutral" });
  assert.deepEqual(resendEventLabel("something_new"), { label: "something_new", tone: "neutral" });
});

test("items: one per Career Planner lead, newest first, each with its status", () => {
  const items = outsideEmailItems(
    [
      { id: "l1", created_at: "2027-01-01T18:43:46Z", intent: "career_planner", plan_email_status: "ok", plan_email_id: "a", plan_email_at: "2027-01-01T18:43:48Z" },
      { id: "l2", created_at: "2027-01-01T18:50:35Z", intent: "career_planner", plan_email_status: "failed: boom", plan_email_id: null, plan_email_at: "2027-01-01T18:50:36Z" },
      { id: "l3", created_at: "2027-01-01T12:00:00Z", intent: "callback", plan_email_status: null, plan_email_id: null, plan_email_at: null },
      { id: "l4", created_at: "2026-12-20T12:00:00Z", intent: "career_planner", plan_email_status: null, plan_email_id: null, plan_email_at: null },
    ],
    new Map([["a", "delivered"]]),
  );
  assert.equal(items.length, 3, "a non-planner enquiry sends no plan email");
  assert.deepEqual(items.map((i) => i.leadId), ["l2", "l1", "l4"]);
  assert.deepEqual(items[0].status, { label: "Send failed: boom", tone: "red" });
  assert.deepEqual(items[1].status, { label: "Delivered", tone: "green" });
  assert.equal(items[1].at, "2027-01-01T18:43:48Z");
  assert.deepEqual(items[2].status, { label: "Not recorded", tone: "neutral" });
  assert.equal(items[2].at, "2026-12-20T12:00:00Z", "falls back to the enquiry time");
});

test("an ok send whose delivery read failed says so, not delivered", () => {
  const [i] = outsideEmailItems(
    [{ id: "l1", created_at: "2027-01-01T18:43:46Z", intent: "career_planner", plan_email_status: "ok", plan_email_id: "a", plan_email_at: null }],
    new Map(),
  );
  assert.equal(i.status.label, "Accepted, delivery not checked");
});

test("a skipped send is shown as skipped", () => {
  const [i] = outsideEmailItems(
    [{ id: "l1", created_at: "2027-01-01T18:43:46Z", intent: "career_planner", plan_email_status: "skipped: no RESEND_API_KEY", plan_email_id: null, plan_email_at: null }],
    new Map(),
  );
  assert.deepEqual(i.status, { label: "Not sent: no RESEND_API_KEY", tone: "amber" });
});

test("MailerLite line", () => {
  assert.equal(mailerliteLine({ kind: "not_configured" }), null);
  assert.equal(mailerliteLine({ kind: "no_email" }), null, "nothing was looked up, so nothing is claimed");
  assert.equal(mailerliteLine({ kind: "unreadable" }), "MailerLite could not be read just now.");
  assert.equal(mailerliteLine({ kind: "absent" }), "Not in MailerLite.");
  assert.equal(
    mailerliteLine({ kind: "found", status: "active", groups: ["PTLL Career Planner"], sent: 0, opens: 0, clicks: 0 }),
    "Active in PTLL Career Planner · no emails sent yet",
  );
  assert.equal(
    mailerliteLine({ kind: "found", status: "active", groups: ["A", "B"], sent: 3, opens: 2, clicks: 1 }),
    "Active in A, B · 3 emails sent, 2 opened, 1 clicked",
  );
  assert.equal(
    mailerliteLine({ kind: "found", status: "unsubscribed", groups: [], sent: 1, opens: 0, clicks: 0 }),
    "Unsubscribed · 1 email sent, 0 opened, 0 clicked",
  );
});

test("setter note: only an AI-run lead with no WhatsApp and nothing sent by us", () => {
  const base = { kind: "person", mode: "ai", identities: [{ channel: "email", consent_state: "opted_in" }], outbound: 0 } as const;
  assert.equal(setterWillNotStart(base), true);
  assert.equal(setterWillNotStart({ ...base, mode: "reply_only" }), true);
  assert.equal(setterWillNotStart({ ...base, mode: "human" }), false, "Callum is in charge: the setter isn't meant to");
  assert.equal(setterWillNotStart({ ...base, outbound: 1 }), false, "a conversation has started");
  assert.equal(setterWillNotStart({ ...base, kind: "site_only" }), false);
  assert.equal(
    setterWillNotStart({ ...base, identities: [...base.identities, { channel: "whatsapp", consent_state: "opted_in" }] }),
    false,
    "WhatsApp leads get the opener",
  );
  assert.equal(
    setterWillNotStart({ ...base, identities: [...base.identities, { channel: "whatsapp", consent_state: "unknown" }] }),
    true,
    "a WhatsApp identity without a yes gets no opener",
  );
});
