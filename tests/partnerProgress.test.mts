// What a gym sees of a learner's course progress, and what it sees when we do
// not know. The whole disclosure is two counts: units approved, units in total.
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { demoProgress, parseProgressResponse, progressView, sessionsToAsk, signProgressRequest, type ProgressSale } from "../app/lib/partnerProgress.ts";

const sale = (o: Partial<ProgressSale> = {}): ProgressSale => ({ id: "s1", stripe_session_id: "cs_1", status: "confirmed", progress_opt_out: false, finished_elsewhere: false, ...o });
const six = { done: 6, total: 12 };

test("signs the exact body it sends", () => {
  const { body, signature } = signProgressRequest(["cs_1"], "k", 123);
  assert.equal(body, '{"v":1,"ts":123,"sessions":["cs_1"]}');
  assert.equal(signature, crypto.createHmac("sha256", "k").update(body).digest("hex"));
});

test("each unit is one section: 6 of 12 is 50%, 3 is 25%, 12 is 100%", () => {
  for (const [done, pct] of [[0, 0], [3, 25], [6, 50], [12, 100]]) {
    assert.deepEqual(progressView(sale(), { cs_1: { done, total: 12 } }), { kind: "progress", done, total: 12, pct });
  }
});

test("an outage is a message, never 0%", () => {
  assert.deepEqual(progressView(sale(), null), { kind: "message", text: "Progress unavailable right now" });
});

test("an unmatched learner is a message, never 0%", () => {
  assert.deepEqual(progressView(sale(), {}), { kind: "message", text: "Progress not available" });
});

test("opt-out wins even when progress was returned or Praxel is down", () => {
  const hidden = { kind: "message", text: "Progress not shared" };
  assert.deepEqual(progressView(sale({ progress_opt_out: true }), { cs_1: six }), hidden);
  assert.deepEqual(progressView(sale({ progress_opt_out: true }), null), hidden);
});

test("finished before Praxel shows 100%, needs no Praxel reply, and still respects an opt-out", () => {
  const done = sale({ finished_elsewhere: true });
  assert.deepEqual(progressView(done, null), { kind: "progress", done: 12, total: 12, pct: 100 });
  assert.deepEqual(sessionsToAsk([done]), []);
  assert.deepEqual(progressView({ ...done, progress_opt_out: true }, null), { kind: "message", text: "Progress not shared" });
});

test("a refunded sale shows nothing", () => {
  assert.deepEqual(progressView(sale({ status: "refunded" }), { cs_1: six }), { kind: "message", text: "—" });
});

test("only confirmed, sharing learners are asked about", () => {
  const ids = sessionsToAsk([sale(), sale({ stripe_session_id: "cs_2", progress_opt_out: true }), sale({ stripe_session_id: "cs_3", status: "refunded" })]);
  assert.deepEqual(ids, ["cs_1"]);
});

test("a reply is rebuilt from the two counts, and ids we did not ask for are dropped", () => {
  const r = parseProgressResponse({ v: 1, results: { cs_1: { ...six, feedback: "secret" }, cs_other: six } }, ["cs_1"]);
  assert.deepEqual(r, { cs_1: six });
});

test("a malformed reply throws, so it reads as an outage and not as zero", () => {
  const bad = [null, {}, { v: 2, results: {} }, { v: 1, results: { cs_1: { done: 0, total: 0 } } }, { v: 1, results: { cs_1: { done: 13, total: 12 } } }, { v: 1, results: { cs_1: { done: "6", total: 12 } } }];
  for (const b of bad) assert.throws(() => parseProgressResponse(b, ["cs_1"]));
});

test("the demo portal runs from finished to not started", () => {
  const pcts = Array.from({ length: 12 }, (_, i) => demoProgress(i)).map((v) => (v.kind === "progress" ? v.pct : -1));
  assert.equal(pcts[0], 100);
  assert.deepEqual(pcts, [...pcts].sort((a, b) => b - a), "a newer demo learner must not be ahead of an older one");
  assert.equal(pcts[11], 0);
});
