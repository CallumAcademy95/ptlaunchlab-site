import { test } from "node:test";
import assert from "node:assert/strict";
import { todaysCalls } from "../app/lib/diary/todays-calls.ts";

test("today's booked calls in UK time, sorted, first names only, ring-ask marked", () => {
  const now = new Date("2026-12-29T09:00:00Z");
  const rows = [
    { id: "2", start_at: "2026-12-29T18:00:00Z", name: "Sam Lee", consultation_id: "c2", status: "booked" },
    { id: "1", start_at: "2026-12-29T12:30:00Z", name: "Alex Kim", consultation_id: "c1", status: "booked" },
    { id: "3", start_at: "2026-12-30T12:00:00Z", name: "Tomorrow Person", consultation_id: "c3", status: "booked" },
    { id: "4", start_at: "2026-12-29T13:00:00Z", name: "Cancelled Person", consultation_id: "c4", status: "cancelled" },
  ];
  assert.deepEqual(todaysCalls(rows, new Set(["c2"]), now), [
    { id: "1", time: "12:30", firstName: "Alex", ringAsk: false, consultationId: "c1" },
    { id: "2", time: "18:00", firstName: "Sam", ringAsk: true, consultationId: "c2" },
  ]);
});

const row = (id: string, start_at: string, extra: { name?: string; status?: string; consultation_id?: string | null } = {}) =>
  ({ id, start_at, name: "Jo Bloggs", consultation_id: `c${id}`, status: "booked", ...extra });

test("BST: the day is the London day, not the UTC day", () => {
  const rows = [row("1", "2027-06-30T23:30:00Z"), row("2", "2027-07-01T23:30:00Z")];
  const calls = todaysCalls(rows, new Set(), new Date("2027-07-01T09:00:00Z"));
  assert.deepEqual(calls.map((c) => [c.id, c.time]), [["1", "00:30"]]);
});

test("only booked rows show: done, no_show and missed_by_us are excluded", () => {
  const at = "2026-12-29T12:00:00Z";
  const rows = [row("1", at), row("2", at, { status: "done" }), row("3", at, { status: "no_show" }), row("4", at, { status: "missed_by_us" })];
  assert.deepEqual(todaysCalls(rows, new Set(), new Date("2026-12-29T09:00:00Z")).map((c) => c.id), ["1"]);
});

test("no consultation id is never a ring ask, and an empty name reads as Lead", () => {
  const rows = [row("1", "2026-12-29T12:00:00Z", { consultation_id: null, name: "  " })];
  assert.deepEqual(todaysCalls(rows, new Set(["c1"]), new Date("2026-12-29T09:00:00Z")), [
    { id: "1", time: "12:00", firstName: "Lead", ringAsk: false, consultationId: null },
  ]);
});
