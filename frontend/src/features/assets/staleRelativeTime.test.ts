import { describe, expect, it } from "vitest";
import i18n from "../../i18n";
import { staleAbsoluteDate, staleRelativeTime } from "./staleRelativeTime";

// A pure, deterministic bucketer: `now` is injected so buckets never depend on
// the wall clock. Mirrors the notifications/relativeTime test discipline.
const NOW = new Date("2026-07-16T12:00:00Z");
const en = i18n.getFixedT("en", "assets");
const fa = i18n.getFixedT("fa", "assets");

const PERSIAN_DIGIT = /[۰-۹]/;

describe("staleRelativeTime", () => {
  it("buckets under 1 hour to 'in the last hour' (en)", () => {
    const iso = new Date(NOW.getTime() - 30 * 60_000).toISOString();
    expect(staleRelativeTime(iso, NOW, en, "gregorian", "en")).toEqual({
      relative: "in the last hour",
    });
  });

  it("uses the _one hours plural at exactly 1 hour (en)", () => {
    const iso = new Date(NOW.getTime() - 3_600_000).toISOString();
    expect(staleRelativeTime(iso, NOW, en, "gregorian", "en")).toEqual({
      relative: "1 hour ago",
    });
  });

  it("buckets multiple hours under 24h (en)", () => {
    const iso = new Date(NOW.getTime() - 2 * 3_600_000).toISOString();
    expect(staleRelativeTime(iso, NOW, en, "gregorian", "en")).toEqual({
      relative: "2 hours ago",
    });
  });

  it("buckets days under 7 days (en)", () => {
    const iso = new Date(NOW.getTime() - 2 * 86_400_000).toISOString();
    expect(staleRelativeTime(iso, NOW, en, "gregorian", "en")).toEqual({
      relative: "2 days ago",
    });
  });

  it("falls through to the absolute date at exactly 7 days (en)", () => {
    const iso = new Date(NOW.getTime() - 7 * 86_400_000).toISOString();
    expect(staleRelativeTime(iso, NOW, en, "gregorian", "en")).toEqual({
      absolute: "2026/07/09",
    });
  });

  it("falls through to the absolute date for anything older (en)", () => {
    const iso = new Date(NOW.getTime() - 30 * 86_400_000).toISOString();
    expect(staleRelativeTime(iso, NOW, en, "gregorian", "en")).toEqual({
      absolute: "2026/06/16",
    });
  });

  it("localizes hour counts to Persian digits (fa)", () => {
    const iso = new Date(NOW.getTime() - 3 * 3_600_000).toISOString();
    expect(staleRelativeTime(iso, NOW, fa, "gregorian", "fa")).toEqual({
      relative: "۳ ساعت پیش",
    });
  });

  it("localizes day counts to Persian digits (fa)", () => {
    const iso = new Date(NOW.getTime() - 4 * 86_400_000).toISOString();
    expect(staleRelativeTime(iso, NOW, fa, "gregorian", "fa")).toEqual({
      relative: "۴ روز پیش",
    });
  });

  it("returns a Jalali absolute date with Persian digits beyond the window (fa)", () => {
    const iso = new Date(NOW.getTime() - 10 * 86_400_000).toISOString();
    const out = staleRelativeTime(iso, NOW, fa, "jalali", "fa");
    expect(out).toHaveProperty("absolute");
    if ("absolute" in out) {
      expect(out.absolute).toMatch(PERSIAN_DIGIT);
      expect(out.absolute).toContain("/");
    }
  });

  it("degrades a null timestamp to an empty absolute date without crashing", () => {
    expect(staleRelativeTime(null, NOW, en, "gregorian", "en")).toEqual({ absolute: "" });
  });
});

describe("staleAbsoluteDate", () => {
  it("formats an ISO timestamp in the Gregorian calendar", () => {
    expect(staleAbsoluteDate("2026-07-09T08:00:00Z", "gregorian", "en")).toBe("2026/07/09");
  });

  it("returns an empty string for a null timestamp", () => {
    expect(staleAbsoluteDate(null, "gregorian", "en")).toBe("");
  });
});
