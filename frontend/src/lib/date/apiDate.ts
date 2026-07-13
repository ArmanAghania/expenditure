import { DateObject } from "react-multi-date-picker";
import type { Calendar, Locale } from "react-date-object";
import gregorian from "react-date-object/calendars/gregorian";
import gregorian_en from "react-date-object/locales/gregorian_en";
import persian from "react-date-object/calendars/persian";
import persian_fa from "react-date-object/locales/persian_fa";
import type { CalendarPref } from "./dateAdapter";

// The API speaks Gregorian ISO (YYYY-MM-DD) EXCLUSIVELY -- request bodies,
// responses, and filter query params (RESEARCH.md Pattern 6). This module is
// the single place Jalali<->Gregorian conversion happens on the frontend;
// every date-bearing screen must route through it (Pitfall 6: a raw Jalali
// string sent to the API silently parses as an ancient Gregorian date).

/**
 * To API: any display-calendar DateObject -> Gregorian ASCII ISO string
 * (the ONLY wire format). gregorian_en guarantees ASCII digits even when
 * the source DateObject renders Persian numerals via persian_fa.
 */
export function dateObjectToApi(d: DateObject): string {
  return new DateObject(d).convert(gregorian, gregorian_en).format("YYYY-MM-DD");
}

/**
 * From API: a stored Gregorian ISO string -> DateObject in the user's
 * display calendar (e.g. persian/persian_fa when calendar_pref is jalali).
 */
export function apiToDateObject(iso: string, calendar: Calendar, locale: Locale): DateObject {
  return new DateObject({
    date: iso,
    format: "YYYY-MM-DD",
    calendar: gregorian,
    locale: gregorian_en,
  }).convert(calendar, locale);
}

/**
 * D-09 default filter range: "this month" means the month boundary in the
 * USER'S calendar_pref -- the first of the current Jalali month for jalali
 * users, not the Gregorian 1st. `today` is injectable for deterministic
 * tests; both endpoints come back as Gregorian ISO wire strings.
 */
export function thisMonthRange(
  calendarPref: CalendarPref,
  today?: DateObject,
): { date_from: string; date_to: string } {
  const calendar: Calendar = calendarPref === "jalali" ? persian : gregorian;
  const locale: Locale = calendarPref === "jalali" ? persian_fa : gregorian_en;
  // Normalize into the pref's calendar so the month boundary is computed in
  // the calendar the user perceives, whatever calendar `today` arrived in.
  const now = (today ? new DateObject(today) : new DateObject({ calendar, locale })).convert(
    calendar,
    locale,
  );
  // Assumption A2 resolved: toFirstOfMonth() exists on react-date-object@2.1.9
  // (verified in index.d.ts and at test runtime); setDay(1) fallback not needed.
  const firstOfMonth = new DateObject(now).toFirstOfMonth();
  return {
    date_from: dateObjectToApi(firstOfMonth),
    date_to: dateObjectToApi(now),
  };
}
