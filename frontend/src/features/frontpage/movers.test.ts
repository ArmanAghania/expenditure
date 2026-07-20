import { describe, expect, it } from "vitest";
import { periodDelta, selectContributors } from "./movers";
import type { TrendPoint } from "../../lib/api/useNetWorth";

// Minimal trend-point factory -- only `value` matters to periodDelta.
const pt = (value: string | null): TrendPoint => ({
  date: "2026-01-01",
  value,
  approximate: false,
});

describe("periodDelta", () => {
  it("returns null with fewer than 2 points (→ em-dash, lede omits the clause)", () => {
    expect(periodDelta([])).toBeNull();
    expect(periodDelta([pt("100")])).toBeNull();
  });

  it("returns null when the first boundary value is null", () => {
    expect(periodDelta([pt(null), pt("100")])).toBeNull();
  });

  it("returns null when the last boundary value is null", () => {
    expect(periodDelta([pt("100"), pt(null)])).toBeNull();
  });

  it("computes a positive up-move decimal-exactly (BigInt, no float)", () => {
    // Long IRR magnitudes that would lose precision through Number().
    const d = periodDelta([pt("100000000000000000"), pt("100000000000000150")]);
    expect(d).not.toBeNull();
    expect(d!.amount).toBe("150");
    expect(d!.direction).toBe("up");
    // Percent is a plain ratio string -- never money-formatted.
    expect(d!.percent).not.toContain("IRR");
    expect(d!.percent).not.toContain(",");
  });

  it("marks a down-move with a negative amount + direction down", () => {
    const d = periodDelta([pt("250"), pt("100")]);
    expect(d!.amount).toBe("-150");
    expect(d!.direction).toBe("down");
  });

  it("marks an unchanged period as flat", () => {
    const d = periodDelta([pt("100.50"), pt("100.50")]);
    expect(d!.direction).toBe("flat");
  });
});

describe("selectContributors", () => {
  const breakdown = [
    { key: "accounts", amount: "500" },
    { key: "gold", amount: "-1200" },
    { key: "crypto", amount: null },
    { key: "manual", amount: "0" },
    { key: "tse", amount: "300" },
  ];

  it("returns the top-N rows sorted by magnitude, skipping null/zero", () => {
    expect(selectContributors(breakdown, 2)).toEqual([
      { key: "gold", amount: "-1200" },
      { key: "accounts", amount: "500" },
    ]);
  });

  it("defaults to the top 3 contributors", () => {
    expect(selectContributors(breakdown)).toEqual([
      { key: "gold", amount: "-1200" },
      { key: "accounts", amount: "500" },
      { key: "tse", amount: "300" },
    ]);
  });

  it("returns an empty list when every row is null or zero", () => {
    expect(
      selectContributors([
        { key: "a", amount: null },
        { key: "b", amount: "0" },
      ]),
    ).toEqual([]);
  });

  it("compares magnitude decimal-exactly, not by float", () => {
    // "-9" has a larger magnitude than "8" -- a naive signed sort would rank it lower.
    expect(selectContributors([
      { key: "a", amount: "8" },
      { key: "b", amount: "-9" },
    ], 1)).toEqual([{ key: "b", amount: "-9" }]);
  });
});
