import { describe, expect, it } from "vitest";
import { selectInsight } from "./insight";
import type { YearWheelData } from "../../lib/api/useYearWheel";
import type { PeriodDelta } from "./movers";

const yearWheel = (spend: (string | null)[]): YearWheelData => ({
  income: Array(12).fill(null),
  spend,
  current_month: 4,
  default_currency: "IRR",
});

const up: PeriodDelta = { amount: "150", percent: "12.0", direction: "up" };
const flat: PeriodDelta = { amount: "0", percent: "0", direction: "flat" };

describe("selectInsight", () => {
  it("prefers the heaviest-spend month (0-based index), skipping null/zero", () => {
    // index 2 (500) is the heaviest genuine spend.
    const spend = ["100", null, "500", "0", "300", null, null, null, null, null, null, null];
    expect(selectInsight({ yearWheel: yearWheel(spend) })).toEqual({
      key: "pullQuote.heaviestSpend",
      values: { month: 2 },
    });
  });

  it("compares spend magnitude decimal-exactly (not by float)", () => {
    const spend = [
      "90000000000000000",
      "90000000000000150",
      ...Array(10).fill(null),
    ];
    expect(selectInsight({ yearWheel: yearWheel(spend) })).toEqual({
      key: "pullQuote.heaviestSpend",
      values: { month: 1 },
    });
  });

  it("falls back to the period-move framing when there is no spend insight", () => {
    expect(
      selectInsight({ yearWheel: yearWheel(Array(12).fill(null)), periodDelta: up }),
    ).toEqual({ key: "pullQuote.periodMove", values: { amount: "150" } });
  });

  it("returns null when the year-wheel is empty and the delta is flat", () => {
    expect(
      selectInsight({ yearWheel: yearWheel(Array(12).fill(null)), periodDelta: flat }),
    ).toBeNull();
  });

  it("returns null when there is no honest insight at all (→ pull-quote omitted)", () => {
    expect(selectInsight({})).toBeNull();
    expect(selectInsight({ periodDelta: null })).toBeNull();
  });
});
