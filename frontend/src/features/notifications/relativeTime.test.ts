import { describe, expect, it } from "vitest";
import i18n from "../../i18n";
import { formatRelativeTime } from "./relativeTime";

// A pure, deterministic formatter: `now` is injected so the buckets never
// depend on the wall clock (UI-SPEC §"Relative strings are static per render").
const NOW = new Date("2026-07-16T12:00:00Z");
const en = i18n.getFixedT("en");
const fa = i18n.getFixedT("fa");

// Persian digit sanity: at least one character from ۰-۹.
const PERSIAN_DIGIT = /[۰-۹]/;

describe("formatRelativeTime", () => {
  it("renders 'Just now' under 60 seconds (en)", () => {
    const iso = new Date(NOW.getTime() - 30_000).toISOString();
    expect(formatRelativeTime(iso, NOW, en, "gregorian", "en")).toBe("Just now");
  });

  it("uses the _one plural at exactly 1 minute (en)", () => {
    const iso = new Date(NOW.getTime() - 60_000).toISOString();
    expect(formatRelativeTime(iso, NOW, en, "gregorian", "en")).toBe("1 minute ago");
  });

  it("uses the _other plural for multiple minutes (en)", () => {
    const iso = new Date(NOW.getTime() - 5 * 60_000).toISOString();
    expect(formatRelativeTime(iso, NOW, en, "gregorian", "en")).toBe("5 minutes ago");
  });

  it("buckets hours under 24 hours (en)", () => {
    const iso = new Date(NOW.getTime() - 3 * 3_600_000).toISOString();
    expect(formatRelativeTime(iso, NOW, en, "gregorian", "en")).toBe("3 hours ago");
  });

  it("buckets days under 7 days (en)", () => {
    const iso = new Date(NOW.getTime() - 2 * 86_400_000).toISOString();
    expect(formatRelativeTime(iso, NOW, en, "gregorian", "en")).toBe("2 days ago");
  });

  it("falls back to an absolute Gregorian date at exactly 7 days (en)", () => {
    const iso = new Date(NOW.getTime() - 7 * 86_400_000).toISOString();
    expect(formatRelativeTime(iso, NOW, en, "gregorian", "en")).toBe("2026/07/09");
  });

  it("falls back to an absolute date for anything older than 7 days (en)", () => {
    const iso = new Date(NOW.getTime() - 30 * 86_400_000).toISOString();
    expect(formatRelativeTime(iso, NOW, en, "gregorian", "en")).toBe("2026/06/16");
  });

  it("localizes minute counts to Persian digits (fa)", () => {
    const iso = new Date(NOW.getTime() - 5 * 60_000).toISOString();
    expect(formatRelativeTime(iso, NOW, fa, "gregorian", "fa")).toBe("۵ دقیقه پیش");
  });

  it("localizes hour counts to Persian digits (fa)", () => {
    const iso = new Date(NOW.getTime() - 3 * 3_600_000).toISOString();
    expect(formatRelativeTime(iso, NOW, fa, "gregorian", "fa")).toBe("۳ ساعت پیش");
  });

  it("renders the just-now string with no digits (fa)", () => {
    const iso = new Date(NOW.getTime() - 10_000).toISOString();
    expect(formatRelativeTime(iso, NOW, fa, "gregorian", "fa")).toBe("هم‌اکنون");
  });

  it("renders a Jalali absolute date with Persian digits for the ≥7-day fallback (fa)", () => {
    const iso = new Date(NOW.getTime() - 10 * 86_400_000).toISOString();
    const out = formatRelativeTime(iso, NOW, fa, "jalali", "fa");
    expect(out).toMatch(PERSIAN_DIGIT);
    expect(out).toContain("/");
    // definitely the absolute branch, never a relative bucket
    expect(out).not.toContain("پیش");
  });
});
