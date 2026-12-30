// tests/plannerNextStepOrdering.test.mts
//
// WHAT THIS PROTECTS
// The Career Planner next-step write is read-merge-write on leads.extra, and
// some taps (Start, which navigates away) bypass the client queue. Without an
// order rule, an older "book" arriving late overwrote a newer "start", and a
// WhatsApp tap after a time tap stayed on "book".
// - Every write may carry `seq` (client clock, strictly increasing per page).
//   A step older than the stored one is ignored; other answers still merge.
// - Requests without `seq` (an old page still open) behave exactly as before.
// - WhatsApp is recorded every tap, but Meta Contact fires once per lead.
// - The database write is compare-and-swap on nextStep.updatedAt, retried.
import { test } from "node:test";
import assert from "node:assert/strict";
import { validateNextStepBody, mergeNextStep, contactAlreadySent } from "../app/lib/plannerNextStep.ts";
import { writeNextStep, MAX_TRIES, type NextStepDb, type NextStepRow } from "../app/lib/plannerNextStepWrite.ts";

const NOW = new Date("2026-12-31T10:00:00Z");
const ns = (extra: Record<string, unknown>) => extra.nextStep as Record<string, unknown>;

test("validate: seq is optional, must be a positive safe integer", () => {
  assert.equal(validateNextStepBody({ token: "t", nextStep: "book", seq: 1798700000000 }, NOW).ok, true);
  assert.equal(validateNextStepBody({ token: "t", nextStep: "book" }, NOW).ok, true);
  for (const bad of [0, -1, 1.5, "5", Number.MAX_SAFE_INTEGER + 2]) {
    assert.equal(validateNextStepBody({ token: "t", nextStep: "book", seq: bad }, NOW).ok, false, String(bad));
  }
});

test("a late, older 'book' does not overwrite a newer 'start'", () => {
  const a = mergeNextStep(null, { token: "t", nextStep: "start", seq: 200 }, "2026-12-31T10:00:01.000Z");
  const b = mergeNextStep(a, { token: "t", nextStep: "book", booked: true, seq: 100 }, "2026-12-31T10:00:02.000Z");
  assert.equal(ns(b).step, "start");
  assert.equal(ns(b).stepSeq, 200);
  assert.equal(ns(b).stepAt, "2026-12-31T10:00:01.000Z");
  assert.equal(ns(b).booked, true, "the time tap still happened, so booked is kept");
});

test("WhatsApp -> time -> WhatsApp ends on whatsapp", () => {
  let e = mergeNextStep(null, { token: "t", nextStep: "whatsapp", seq: 1 }, "a");
  e = mergeNextStep(e, { token: "t", nextStep: "book", booked: true, seq: 2 }, "b");
  e = mergeNextStep(e, { token: "t", nextStep: "whatsapp", seq: 3 }, "c");
  assert.equal(ns(e).step, "whatsapp");
  assert.equal(ns(e).contactAt, "a", "first contact time is kept");
});

test("an equal seq is stale too (a duplicate delivery)", () => {
  const a = mergeNextStep(null, { token: "t", nextStep: "start", seq: 5 }, "a");
  assert.equal(ns(mergeNextStep(a, { token: "t", nextStep: "book", seq: 5 }, "b")).step, "start");
});

test("no seq: last arrival wins, exactly as before", () => {
  const a = mergeNextStep(null, { token: "t", nextStep: "start", seq: 200 }, "a");
  const b = mergeNextStep(a, { token: "t", nextStep: "book" }, "b");
  assert.equal(ns(b).step, "book");
});

test("a stale step still merges the other answers", () => {
  const a = mergeNextStep(null, { token: "t", nextStep: "start", seq: 9 }, "a");
  const b = mergeNextStep(a, { token: "t", nextStep: "book", priceFit: "plan", seq: 3 }, "b");
  assert.equal(ns(b).priceFit, "plan");
  assert.equal(ns(b).step, "start");
});

test("Meta Contact fires once per lead, however many WhatsApp taps", () => {
  assert.equal(contactAlreadySent(null), false);
  assert.equal(contactAlreadySent({ step: "book" }), false);
  assert.equal(contactAlreadySent({ step: "whatsapp" }), true, "rows from before contactAt existed");
  assert.equal(contactAlreadySent({ step: "book", contactAt: "x" }), true);
});

// ---- compare-and-swap write ----
let revN = 0;
const rev = () => `rev-${++revN}`;
const revOf = (extra: unknown) => ((extra as { nextStep?: { rev?: string } } | null)?.nextStep?.rev ?? null);

/** A fake leads row. `afterRead(n)` runs AFTER read n has taken its snapshot: the place a competing request lands. */
function fakeDb(rows: Record<string, unknown>[], afterRead?: (n: number) => void) {
  let reads = 0;
  const stats = { reads: 0, conflicts: 0, writes: 0 };
  const db: NextStepDb = {
    async read() {
      const snap = structuredClone(rows[0]) as unknown as NextStepRow;
      reads++; stats.reads = reads;
      afterRead?.(reads);
      return snap;
    },
    async writeIf(extra, prevRev) {
      if (revOf(rows[0].extra) !== prevRev) { stats.conflicts++; return false; }
      rows[0] = { ...rows[0], extra }; stats.writes++; return true;
    },
  };
  return { db, stats };
}

test("CAS: a competing write between read and write makes it retry, and nothing is lost", async () => {
  const rows: Record<string, unknown>[] = [{ id: "L", extra: { band: "prime" } }];
  // After the first read has taken its snapshot, another request records priceFit.
  const { db, stats } = fakeDb(rows, (n) => { if (n === 1) rows[0] = { ...rows[0], extra: { band: "prime", nextStep: { priceFit: "yes", rev: "other" } } }; });
  const r = await writeNextStep(db, { token: "t", nextStep: "start", seq: 10 }, () => "2026-12-31T10:00:00.000Z", rev);
  assert.equal(r.ok, true);
  assert.equal(stats.conflicts, 1, "the first conditional write failed");
  assert.equal(stats.reads, 2, "and it re-read");
  const n = ns(rows[0].extra as Record<string, unknown>);
  assert.equal(n.priceFit, "yes", "the other request's answer survived");
  assert.equal(n.step, "start");
  assert.notEqual(n.rev, "other", "a fresh revision was stamped");
});

test("CAS: a late, older 'book' racing a newer 'start' cannot win", async () => {
  const rows: Record<string, unknown>[] = [{ id: "L", extra: {} }];
  // book (seq 1) reads, then start (seq 2) lands before book writes.
  const { db } = fakeDb(rows, (n) => { if (n === 1) rows[0] = { ...rows[0], extra: { nextStep: { step: "start", stepSeq: 2, rev: "s" } } }; });
  const r = await writeNextStep(db, { token: "t", nextStep: "book", booked: true, seq: 1 }, () => "z", rev);
  assert.equal(r.ok, true);
  assert.equal(ns(rows[0].extra as Record<string, unknown>).step, "start");
  assert.equal(ns(rows[0].extra as Record<string, unknown>).booked, true);
});

test("CAS: a row from before rev existed matches on rev = null", async () => {
  const rows: Record<string, unknown>[] = [{ id: "L", extra: { nextStep: { step: "book", updatedAt: "old" } } }];
  const { db, stats } = fakeDb(rows);
  const r = await writeNextStep(db, { token: "t", nextStep: "whatsapp", seq: 5 }, () => "z", rev);
  assert.equal(r.ok, true);
  assert.equal(stats.conflicts, 0);
  assert.equal(ns(rows[0].extra as Record<string, unknown>).step, "whatsapp");
});

test("CAS: returns the previous nextStep so the route can decide on CAPI", async () => {
  const rows: Record<string, unknown>[] = [{ id: "L", extra: { nextStep: { booked: true, rev: "u1" } } }];
  const r = await writeNextStep(fakeDb(rows).db, { token: "t", nextStep: "book", booked: true }, () => "z", rev);
  assert.equal(r.ok && r.prev?.booked, true);
});

test("CAS: missing row is reported, never created", async () => {
  const db: NextStepDb = { read: async () => null, writeIf: async () => { throw new Error("no"); } };
  assert.deepEqual(await writeNextStep(db, { token: "t", nextStep: "book" }, () => "z", rev), { ok: false, notFound: true });
});

test("CAS: after MAX_TRIES conflicts it reports busy and never writes blind", async () => {
  let attempts = 0;
  const db: NextStepDb = { read: async () => ({ id: "L", extra: {} }), writeIf: async () => { attempts++; return false; } };
  assert.deepEqual(await writeNextStep(db, { token: "t", nextStep: "start", seq: 1 }, () => "z", rev), { ok: false, busy: true });
  assert.equal(attempts, MAX_TRIES);
});

test("legacy WhatsApp marker survives a later step, so Contact can't fire twice", () => {
  const e = mergeNextStep({ nextStep: { step: "whatsapp", stepAt: "t0" } }, { token: "t", nextStep: "book", booked: true, seq: 9 }, "t1");
  assert.equal(ns(e).step, "book");
  assert.equal(ns(e).contactAt, "t0");
  assert.equal(contactAlreadySent(ns(e)), true);
});
