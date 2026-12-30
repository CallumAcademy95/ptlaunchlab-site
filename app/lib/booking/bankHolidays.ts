// England & Wales bank holidays (London wall dates). Pure, no @/ imports, so
// node --test can load it. Source: https://www.gov.uk/bank-holidays.json
// ("england-and-wales"), copied 30 Dec 2026. Extend it before the end of
// 2028: tests/booking-bank-holidays.test.mts fails once it covers less than a
// year ahead.

export const BANK_HOLIDAYS_EW: readonly string[] = [
  "2026-01-01", "2026-04-03", "2026-04-06", "2026-05-04", "2026-05-25", "2026-08-31", "2026-12-25", "2026-12-28",
  "2027-01-01", "2027-03-26", "2027-03-29", "2027-05-03", "2027-05-31", "2027-08-30", "2027-12-27", "2027-12-28",
  "2028-01-03", "2028-04-14", "2028-04-17", "2028-05-01", "2028-05-29", "2028-08-28", "2028-12-25", "2028-12-26",
  "2029-01-01", "2029-03-30", "2029-04-02", "2029-05-07", "2029-05-28", "2029-08-27", "2029-12-25", "2029-12-26",
];

const SET = new Set(BANK_HOLIDAYS_EW);

/** `day` is a London date, YYYY-MM-DD. */
export function isBankHoliday(day: string): boolean {
  return SET.has(day);
}

/** Last date the list is known to cover (31 Dec of its final year). */
export function bankHolidaysCoverUntil(): string {
  return `${BANK_HOLIDAYS_EW[BANK_HOLIDAYS_EW.length - 1].slice(0, 4)}-12-31`;
}

let warned = false;

/**
 * False for a bank holiday AND for any date past the end of the list: an
 * out-of-date list closes those days rather than quietly offering holidays.
 * Logs once per process so the expiry shows up in the server logs.
 */
export function isBookableDate(day: string): boolean {
  if (day > bankHolidaysCoverUntil()) {
    if (!warned) {
      warned = true;
      console.error(`[booking] bank holiday list ends ${bankHolidaysCoverUntil()}; days after it are closed until app/lib/booking/bankHolidays.ts is extended`);
    }
    return false;
  }
  return !isBankHoliday(day);
}
