// tests/pushStatusReason.test.mts
//
// WHAT THIS PROTECTS
// From 23 Dec 2026 every lead's push_status read "failed: no device" because the
// owner's only push subscription had gone (the push service said it expired, and
// it was pruned). The same label was also used for "VAPID keys not set" and "every
// device failed", so the admin badge could not say which. push_status now names the
// cause, and every no-device variant still starts with "failed: no device".
import { test } from "node:test";
import assert from "node:assert/strict";
import { pushStatus } from "../app/lib/leads.ts";
import { sendOwnerPush, type OwnerPushDb } from "../app/lib/owner-push.ts";

type Row = { id: string; endpoint: string; p256dh: string; auth: string; failure_count: number | null };
function fakeDb(rows: Row[]): OwnerPushDb {
  const ok = Promise.resolve({ data: null, error: null });
  return {
    from: () => ({
      select: () => Promise.resolve({ data: rows, error: null }),
      delete: () => ({ eq: () => ok }),
      update: () => ({ eq: () => ok }),
    }),
  };
}
const row = (id: string): Row => ({ id, endpoint: `https://push.example.com/${id}`, p256dh: "k", auth: "a", failure_count: 0 });
const env = { VAPID_PUBLIC_KEY: "pub", VAPID_PRIVATE_KEY: "priv" };
const P = { title: "t" };
const fail = (statusCode: number) => async () => { throw Object.assign(new Error("x"), { statusCode }); };

test("no subscriptions at all: 'no device subscribed'", async () => {
  const r = await sendOwnerPush(fakeDb([]), P, { env, send: async () => {} });
  assert.equal(r.subscriptions, 0);
  assert.equal(pushStatus(r), "failed: no device subscribed");
});

test("keys missing: says push is disabled, not 'no device'", async () => {
  const r = await sendOwnerPush(fakeDb([row("a")]), P, { env: {}, send: async () => {} });
  assert.equal(r.disabled, true);
  assert.equal(pushStatus(r), "failed: push disabled (VAPID keys not set)");
});

test("the only device expired (410) and was removed: says so", async () => {
  const r = await sendOwnerPush(fakeDb([row("a")]), P, { env, send: fail(410) });
  assert.equal(r.removed, 1);
  assert.equal(pushStatus(r), "failed: no device (1 expired, removed)");
});

test("every device failed for another reason: says how many", async () => {
  const r = await sendOwnerPush(fakeDb([row("a"), row("b")]), P, { env, send: fail(500) });
  assert.equal(pushStatus(r), "failed: all 2 devices failed");
  assert.equal(pushStatus({ sent: 0, failed: 1, removed: 1 }), "failed: all 2 devices failed", "a failure outranks a removal and both are counted");
});

test("one device works: ok", async () => {
  let n = 0;
  const r = await sendOwnerPush(fakeDb([row("a"), row("b")]), P, { env, send: async () => { if (n++ === 0) throw Object.assign(new Error("x"), { statusCode: 410 }); } });
  assert.equal(pushStatus(r), "ok");
});

test("load error and older callers still work", () => {
  assert.equal(pushStatus({ sent: 0, error: "x" }), "failed: x");
  assert.equal(pushStatus({ sent: 1 }), "ok");
  assert.equal(pushStatus({ sent: 0 }), "failed: no device subscribed");
  for (const s of ["failed: no device subscribed", "failed: no device (1 expired, removed)"]) assert.ok(s.startsWith("failed: no device"));
});
