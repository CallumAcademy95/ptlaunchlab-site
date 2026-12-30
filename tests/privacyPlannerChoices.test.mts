// tests/privacyPlannerChoices.test.mts
//
// WHAT THIS PROTECTS
// The Career Planner asks two separate, optional, unticked questions (WhatsApp/text,
// and email about the course), always emails a copy of the plan, and can send the
// plan on WhatsApp. The privacy policy must describe that, and must not say every
// planner submission joins the mailing list (MailerLite only gets planner leads who
// ticked the email box).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mailerliteAllowed } from "../app/lib/planReview.ts";

const page = readFileSync(new URL("../app/privacy/page.tsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("the policy describes the planner's two separate optional choices", () => {
  assert.match(page, /Career Planner asks two separate questions/);
  assert.match(page, /Both are optional and unticked/);
  assert.match(page, /WhatsApp or text/);
  assert.match(page, /we email you a copy of your plan whether or not you tick either box/i);
});

test("the policy describes WhatsApp plan delivery as a reply to your request, not marketing", () => {
  assert.match(page, /If you choose to get your plan on WhatsApp/);
  assert.match(page, /does not by itself mean you have agreed to marketing messages/);
  assert.match(page, /If you message us using the WhatsApp button on your plan, we reply with your plan summary/);
  assert.match(page, /Where the option is available, you can also choose WhatsApp when we ask where to send your plan/);
  assert.match(page, /we only message you on WhatsApp if you tick the WhatsApp box or ask for your plan there/);
});

test("the policy states the lawful bases and how to withdraw", () => {
  assert.match(page, /We send these messages only with your consent/);
  assert.match(page, /If you tick neither, we won't send you marketing messages/);
  assert.match(page, /withdraw your consent at any time by replying STOP to a WhatsApp or text message, unsubscribing from an email, or contacting us/);
  assert.match(page, /"Career Planner contact choices", "[^"]+", "Consent"/);
  assert.match(page, /"Career Planner answers, name, email and mobile", "[^"]+", "Legitimate interests"/);
});

test("MailerLite: planner leads join the list only if they ticked the email box (matches the code)", () => {
  assert.equal(mailerliteAllowed({ whatsappAt: "2026-12-31T00:00:00Z", emailAt: null }), false);
  assert.equal(mailerliteAllowed({ whatsappAt: null, emailAt: "2026-12-31T00:00:00Z" }), true);
  assert.equal(mailerliteAllowed({ whatsappAt: null, emailAt: null }), false);
  assert.equal(mailerliteAllowed({ whatsappAt: "2026-12-31T00:00:00Z", emailAt: "2026-12-31T00:00:00Z" }), true);
  assert.doesNotMatch(page, /such as the quiz, the career planner or a webinar registration, your name and email address are added/);
  assert.match(page, /On the Career Planner, this happens only if you tick the box/);
});
