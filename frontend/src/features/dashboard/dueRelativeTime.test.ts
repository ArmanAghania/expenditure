import { describe, expect, it } from "vitest";
import i18n from "../../i18n";
import { dueRelativeTime } from "./dueRelativeTime";

// A pure, deterministic formatter: `now` is injected so the buckets never
// depend on the wall clock. `now` is a fixed local noon so the whole-day
// difference is computed against the LOCAL calendar day (time-of-day agnostic).
const NOW = new Date(2026, 6, 16, 12, 0, 0); // 2026-07-16, local noon
const en = i18n.getFixedT("en");
const fa = i18n.getFixedT("fa");

// Persian digit sanity: at least one character from ۰-۹.
const PERSIAN_DIGIT = /[۰-۹]/;

describe("dueRelativeTime", () => {
  it("returns 'Today' for a due date equal to today (en)", () => {
    expect(dueRelativeTime("2026-07-16", NOW, en, "en")).toBe("Today");
  });

  it("returns 'Today' regardless of the time-of-day on `now`", () => {
    // Late-evening `now` must still classify the same calendar day as today.
    const lateNow = new Date(2026, 6, 16, 23, 30, 0);
    expect(dueRelativeTime("2026-07-16", lateNow, en, "en")).toBe("Today");
  });

  it("returns 'Tomorrow' for +1 day (en)", () => {
    expect(dueRelativeTime("2026-07-17", NOW, en, "en")).toBe("Tomorrow");
  });

  it("uses the _other plural for +N days within the horizon (en)", () => {
    expect(dueRelativeTime("2026-07-19", NOW, en, "en")).toBe("in 3 days");
  });

  it("uses the _one plural at exactly +2 days? no -- +1 is tomorrow; checks the 14-day inclusive edge (en)", () => {
    expect(dueRelativeTime("2026-07-30", NOW, en, "en")).toBe("in 14 days");
  });

  it("returns 'Yesterday' for -1 day (en)", () => {
    expect(dueRelativeTime("2026-07-15", NOW, en, "en")).toBe("Yesterday");
  });

  it("uses the _other plural for -N days within the horizon (en)", () => {
    expect(dueRelativeTime("2026-07-13", NOW, en, "en")).toBe("3 days ago");
  });

  it("uses the _one plural for exactly -1... covered; checks the -14 inclusive edge (en)", () => {
    expect(dueRelativeTime("2026-07-02", NOW, en, "en")).toBe("14 days ago");
  });

  it("returns null beyond the +14 day future horizon (en)", () => {
    expect(dueRelativeTime("2026-07-31", NOW, en, "en")).toBeNull();
  });

  it("returns null beyond the -14 day past horizon (en)", () => {
    expect(dueRelativeTime("2026-07-01", NOW, en, "en")).toBeNull();
  });

  it("localizes the future count to Persian digits (fa)", () => {
    const out = dueRelativeTime("2026-07-19", NOW, fa, "fa");
    expect(out).toBe("۳ روز دیگر");
    expect(out).toMatch(PERSIAN_DIGIT);
  });

  it("localizes the past count to Persian digits (fa)", () => {
    const out = dueRelativeTime("2026-07-13", NOW, fa, "fa");
    expect(out).toBe("۳ روز پیش");
    expect(out).toMatch(PERSIAN_DIGIT);
  });

  it("returns the plain 'Today' word with no digits (fa)", () => {
    expect(dueRelativeTime("2026-07-16", NOW, fa, "fa")).toBe("امروز");
  });

  it("returns null beyond the horizon in fa too (so the caller shows the absolute date alone)", () => {
    expect(dueRelativeTime("2026-09-01", NOW, fa, "fa")).toBeNull();
  });
});
