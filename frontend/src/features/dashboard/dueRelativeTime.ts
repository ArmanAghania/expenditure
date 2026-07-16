import type { TFunction } from "i18next";
import { toPersianDigits } from "../../lib/date/persianDigits";

// UI-SPEC §"Numeral & Locale Display Rules" (line 118): the Dashboard shows a
// RELATIVE due-date phrase alongside the absolute calendar_pref date. This is
// the future+past extension of the Phase 5 notifications `relativeTime` bucket
// utility (do NOT modify that shared past-only formatter -- this one adds the
// future buckets and uses the `dashboard:` namespace keys shipped by 06-06).
//
// Buckets (UI-SPEC verbatim): today, tomorrow, "in {{count}} days" (up to the
// ~14-day near horizon), yesterday, "{{count}} days ago"; ANYTHING beyond the
// horizon in either direction returns null so the caller renders only the
// absolute date (relative time stops being useful past two weeks out).
//
// NOTE (deviation from the PLAN's assumed key names): 06-06 shipped the
// dashboard relative-time keys as `relativeToday` / `relativeTomorrow` /
// `relativeInDays` / `relativeYesterday` / `relativeDaysAgo` (the `relative*`
// prefix). The plan text referenced the un-prefixed forms (`dashboard:today`
// etc.); those keys do NOT exist in dashboard.json, so using them would leave
// the raw key visible. The shipped keys are authoritative and used here.

const HORIZON_DAYS = 14; // near horizon: beyond ±14 days -> absolute date alone.
const MS_PER_DAY = 86_400_000;

/** Whole-day signed difference between two dates, computed against each date's
 * LOCAL calendar day (midnight-to-midnight) so the result is time-of-day
 * agnostic -- a due date "today" reads as today whether `now` is 00:30 or
 * 23:30. `dueIso` is a Gregorian "YYYY-MM-DD" wire string (the API speaks
 * Gregorian ISO exclusively). Math.round tolerates the ±1h DST wobble. */
function wholeDayDelta(dueIso: string, now: Date): number {
  const [year, month, day] = dueIso.slice(0, 10).split("-").map(Number);
  const dueMidnight = new Date(year, month - 1, day).getTime();
  const nowMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.round((dueMidnight - nowMidnight) / MS_PER_DAY);
}

/**
 * Relative due-date phrase, or `null` when the due date is beyond the ±14-day
 * near horizon (the caller then shows the absolute calendar_pref date alone).
 *
 * @param dueIso  the due date as a Gregorian "YYYY-MM-DD" wire string
 * @param now     injected "now" (keeps the buckets deterministic per render)
 * @param t       a bound TFunction resolving the `dashboard:` namespace
 * @param locale  "fa" localizes the interpolated count to Persian digits
 */
export function dueRelativeTime(
  dueIso: string,
  now: Date,
  t: TFunction,
  locale: "en" | "fa",
): string | null {
  const delta = wholeDayDelta(dueIso, now);

  let result: string;
  if (delta === 0) {
    result = t("dashboard:relativeToday");
  } else if (delta === 1) {
    result = t("dashboard:relativeTomorrow");
  } else if (delta > 1 && delta <= HORIZON_DAYS) {
    result = t("dashboard:relativeInDays", { count: delta });
  } else if (delta === -1) {
    result = t("dashboard:relativeYesterday");
  } else if (delta < -1 && delta >= -HORIZON_DAYS) {
    result = t("dashboard:relativeDaysAgo", { count: -delta });
  } else {
    // Beyond the near horizon in either direction -- no relative phrase.
    return null;
  }

  // i18next interpolates the raw {{count}} as ASCII; the inherited numeral rule
  // localizes it to Persian digits in fa (same mechanism as relativeTime.ts).
  return locale === "fa" ? toPersianDigits(result) : result;
}
