import type { TFunction } from "i18next";
import persian from "react-date-object/calendars/persian";
import persian_fa from "react-date-object/locales/persian_fa";
import gregorian from "react-date-object/calendars/gregorian";
import gregorian_en from "react-date-object/locales/gregorian_en";
import * as apiDate from "../../lib/date/apiDate";
import { toPersianDigits } from "../../lib/date/persianDigits";

// UI-SPEC §"Numeral & Locale Display Rules": relative time is hand-bucketed
// i18n strings, NOT a date library and NOT the browser-native relative-time
// formatter (checker note 7 -- a second formatting pipeline would drift from
// the project's established Persian-digit + Jalali display path). Buckets are
// computed client-side from `created_at` against an injected `now`, so the
// result is deterministic and static per render (the dropdown refetches on each
// open, which is fresh enough -- no ticking timer required).
const MINUTE = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;
const WEEK = 604_800_000;

/**
 * Bucketed relative-time formatter with a ≥7-day absolute-date fallback.
 *
 * Buckets (UI-SPEC verbatim): <60s → "Just now"; <60min → "{{count}} minutes
 * ago"; <24h → "{{count}} hours ago"; <7d → "{{count}} days ago"; exactly 7
 * days or older → the absolute date in the user's calendar_pref via the exact
 * `.format("YYYY/MM/DD")` path the transactions list uses (reused verbatim, one
 * call -- never a second date-formatting pipeline).
 *
 * `calendar`/`locale` take the repo's persisted union types (UserSettings
 * `calendar_pref` and the UI `locale`) so callers pass them straight through.
 */
export function formatRelativeTime(
  createdAtIso: string,
  now: Date,
  t: TFunction,
  calendar: "jalali" | "gregorian",
  locale: "en" | "fa",
): string {
  const diffMs = now.getTime() - new Date(createdAtIso).getTime();

  let result: string;
  if (diffMs < MINUTE) {
    result = t("notifications:relativeJustNow");
  } else if (diffMs < HOUR) {
    result = t("notifications:relativeMinutes", { count: Math.floor(diffMs / MINUTE) });
  } else if (diffMs < DAY) {
    result = t("notifications:relativeHours", { count: Math.floor(diffMs / HOUR) });
  } else if (diffMs < WEEK) {
    result = t("notifications:relativeDays", { count: Math.floor(diffMs / DAY) });
  } else {
    // ≥7-day fallback: same calendar/locale mapping as useCalendarConfig
    // (jalali → persian/persian_fa, else gregorian/gregorian_en) and the same
    // "YYYY/MM/DD" format string the transactions list renders. persian_fa
    // already emits Persian digits, so no extra localization is applied here.
    const cal = calendar === "jalali" ? persian : gregorian;
    const loc = calendar === "jalali" ? persian_fa : gregorian_en;
    return apiDate.apiToDateObject(createdAtIso.slice(0, 10), cal, loc).format("YYYY/MM/DD");
  }

  // i18next interpolates the raw {{count}} as ASCII; the inherited numeral rule
  // localizes it to Persian digits in fa (same mechanism as everywhere else).
  return locale === "fa" ? toPersianDigits(result) : result;
}
