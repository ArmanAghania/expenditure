import { describe, expect, it } from "vitest";
import { DateObject } from "react-multi-date-picker";
import persian from "react-date-object/calendars/persian";
import persian_fa from "react-date-object/locales/persian_fa";
import gregorian from "react-date-object/calendars/gregorian";
import gregorian_en from "react-date-object/locales/gregorian_en";
import { apiToDateObject, dateObjectToApi, thisMonthRange } from "./apiDate";

// Live-verified Jalali<->Gregorian pairs (confirmed inside the real backend
// container during Phase 2 Plan 02-01 -- do NOT invent new pairs):
//   Jalali 1404-01-01 <-> Gregorian 2025-03-21 (Nowruz)
//   Jalali 1403-12-30 <-> Gregorian 2025-03-20 (leap-year Esfand 30)
const ISO_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

describe("dateObjectToApi", () => {
  it("converts a Jalali-picked DateObject to the Gregorian ASCII ISO wire format (Nowruz)", () => {
    const nowruz = new DateObject({
      calendar: persian,
      locale: persian_fa,
      year: 1404,
      month: 1,
      day: 1,
    });
    const wire = dateObjectToApi(nowruz);
    expect(wire).toBe("2025-03-21");
    expect(wire).toMatch(ISO_PATTERN); // ASCII digits, never Persian numerals
  });

  it("handles the Jalali leap day Esfand 30", () => {
    const leapDay = new DateObject({
      calendar: persian,
      locale: persian_fa,
      year: 1403,
      month: 12,
      day: 30,
    });
    expect(dateObjectToApi(leapDay)).toBe("2025-03-20");
  });
});

describe("apiToDateObject", () => {
  it("parses a stored Gregorian ISO string into a Jalali display DateObject", () => {
    const d = apiToDateObject("2025-03-21", persian, persian_fa);
    expect(d.year).toBe(1404);
    expect(d.month.number).toBe(1);
    expect(d.day).toBe(1);
  });

  it("passes Gregorian ISO through unchanged for a Gregorian display calendar", () => {
    const d = apiToDateObject("2026-07-13", gregorian, gregorian_en);
    expect(d.format("YYYY-MM-DD")).toBe("2026-07-13");
  });

  it("round-trips API -> display -> API without drift (leap-safe)", () => {
    for (const iso of ["2025-03-20", "2025-03-21"]) {
      expect(dateObjectToApi(apiToDateObject(iso, persian, persian_fa))).toBe(iso);
    }
  });
});

describe("thisMonthRange", () => {
  it("uses the JALALI month boundary when calendar_pref is jalali", () => {
    // Injected "today": Jalali 1403-12-30 (== Gregorian 2025-03-20, verified pair).
    const today = new DateObject({
      calendar: persian,
      locale: persian_fa,
      year: 1403,
      month: 12,
      day: 30,
    });
    const range = thisMonthRange("jalali", today);
    // First of Esfand 1403 is 29 days before the verified 1403-12-30 <-> 2025-03-20
    // pair (days within one Jalali month map to consecutive Gregorian days).
    expect(range.date_from).toBe("2025-02-19");
    expect(range.date_to).toBe("2025-03-20");
    // NOT the Gregorian month's first day -- the boundary is the user's calendar.
    expect(range.date_from).not.toBe("2025-03-01");
    // Structural proof: the range start is the 1st of the same Jalali month.
    const first = apiToDateObject(range.date_from, persian, persian_fa);
    expect(first.year).toBe(1403);
    expect(first.month.number).toBe(12);
    expect(first.day).toBe(1);
  });

  it("uses the Gregorian month boundary when calendar_pref is gregorian", () => {
    const today = new DateObject({
      calendar: gregorian,
      locale: gregorian_en,
      year: 2026,
      month: 7,
      day: 13,
    });
    const range = thisMonthRange("gregorian", today);
    expect(range.date_from).toBe("2026-07-01");
    expect(range.date_to).toBe("2026-07-13");
  });

  it("emits only ASCII zero-padded ISO strings", () => {
    const jalaliToday = new DateObject({
      calendar: persian,
      locale: persian_fa,
      year: 1404,
      month: 1,
      day: 1,
    });
    const range = thisMonthRange("jalali", jalaliToday);
    expect(range.date_from).toMatch(ISO_PATTERN);
    expect(range.date_to).toMatch(ISO_PATTERN);
    expect(range.date_to).toBe("2025-03-21");
  });

  it("defaults 'today' to the current date when no override is injected", () => {
    const range = thisMonthRange("gregorian");
    expect(range.date_from).toMatch(ISO_PATTERN);
    expect(range.date_to).toMatch(ISO_PATTERN);
    expect(range.date_from <= range.date_to).toBe(true);
    expect(range.date_from.slice(8)).toBe("01");
  });
});
