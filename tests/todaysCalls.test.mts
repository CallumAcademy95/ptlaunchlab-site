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
