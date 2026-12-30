// tests/booking-bank-holidays.test.mts
//
// WHAT THIS PROTECTS
// No call time is ever offered (or accepted) on an England & Wales bank
// holiday, even when Callum's weekly hours cover that weekday. The live
// planner offered Fri 1 Jan 2027 before this.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeSlots, isSlotFree, type Rules } from "../app/lib/booking/slots.ts";
import { isBankHoliday, BANK_HOLIDAYS_EW, bankHolidaysCoverUntil } from "../app/lib/booking/bankHolidays.ts";
import { londonDate } from "../app/lib/booking/london.ts";

const weekdays = { "1": [{ start: "09:30", end: "11:00" }], "2": [{ start: "09:30", end: "11:00" }], "3": [{ start: "09:30", end: "11:00" }], "4": [{ start: "09:30", end: "11:00" }], "5": [{ start: "09:30", end: "11:00" }] };
const rules: Rules = { weeklyHours: weekdays, daysOff: [], minNoticeMinutes: 0, horizonDays: 7, bufferMinutes: 0, maxPerDay: null };

test("New Year's Day 2027 (a Friday) offers nothing; the next times are Mon 4 Jan", () => {
  const now = Date.parse("2026-12-31T21:00:00Z"); // Thu 31 Dec, evening
  const slots = computeSlots(rules, [], [], now);
  assert.ok(slots.length > 0);
  assert.ok(!slots.some((s) => londonDate(s) === "2027-01-01"), "1 Jan must not be offered");
  assert.equal(londonDate(slots[0]), "2027-01-04");
});

test("a bank-holiday time is not accepted at booking either", () => {
  const now = Date.parse("2026-12-30T21:00:00Z");
  assert.equal(isSlotFree(rules, [], [], now, Date.parse("2027-01-01T09:30:00Z")), false);
  assert.equal(isSlotFree(rules, [], [], now, Date.parse("2027-01-04T09:30:00Z")), true);
});

test("Easter 2027 and the Christmas 2027 substitute days are bank holidays", () => {
  for (const d of ["2027-03-26", "2027-03-29", "2027-05-03", "2027-05-31", "2027-08-30", "2027-12-27", "2027-12-28"]) assert.ok(isBankHoliday(d), d);
  assert.ok(!isBankHoliday("2027-12-29"));
  assert.ok(!isBankHoliday("2027-01-04"));
});

test("an ordinary week is unchanged", () => {
  const now = Date.parse("2027-01-10T20:00:00Z"); // Sun 10 Jan
  const slots = computeSlots({ ...rules, horizonDays: 6 }, [], [], now);
  assert.equal(slots.length, 5 * 3);
});

test("past the end of the list, days are closed rather than offered (fail safe)", () => {
  const now = Date.parse("2029-12-28T20:00:00Z"); // Fri 28 Dec 2029
  const slots = computeSlots({ ...rules, horizonDays: 10 }, [], [], now);
  assert.ok(slots.length > 0, "Mon 31 Dec 2029 is still inside the list");
  assert.ok(slots.every((s) => londonDate(s) <= bankHolidaysCoverUntil()), "nothing after the list's end");
  assert.equal(isSlotFree({ ...rules, horizonDays: 10 }, [], [], now, Date.parse("2030-01-02T09:30:00Z")), false);
});

test("the list runs at least a year ahead of today, so it can't silently expire", () => {
  const yearAhead = new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString().slice(0, 10);
  assert.ok(bankHolidaysCoverUntil() >= yearAhead, `bank holiday list ends ${bankHolidaysCoverUntil()}; extend it from gov.uk/bank-holidays.json`);
  assert.ok(BANK_HOLIDAYS_EW.every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)));
});
