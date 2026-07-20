import { describe, expect, it } from "vitest";
import {
  absDecimal,
  divideDecimals,
  isZeroDecimal,
  percentString,
  subtractDecimals,
} from "./decimalMath";

describe("decimalMath (BigInt, no Number)", () => {
  it("divides value_irr by quantity to the per-unit rate", () => {
    // 4,500,000,000 IRR held as 5,000 USD -> 900,000 IRR per $1.
    expect(divideDecimals("4500000000", "5000", 0)).toBe("900000");
  });

  it("divides with fractional quantity and rounds half-up", () => {
    expect(divideDecimals("4500000000", "5000.5", 2)).toBe("899910.01");
    expect(divideDecimals("10", "3", 3)).toBe("3.333");
    expect(divideDecimals("1", "8", 2)).toBe("0.13"); // 0.125 -> 0.13 half-up
  });

  it("returns 0 when dividing by zero (degenerate row degrades quietly)", () => {
    expect(divideDecimals("100", "0", 2)).toBe("0");
    expect(percentString("100", "0")).toBe("0");
  });

  it("subtracts decimal strings exactly (cost = value_irr - gain)", () => {
    expect(subtractDecimals("4500000000", "500000000")).toBe("4000000000");
    expect(subtractDecimals("100.25", "100.75")).toBe("-0.50");
    expect(subtractDecimals("5", "5")).toBe("0");
  });

  it("computes the gain percentage relative to cost", () => {
    // gain 500,000,000 on a 4,000,000,000 cost = +12.5%.
    const cost = subtractDecimals("4500000000", "500000000");
    expect(percentString("500000000", cost, 1)).toBe("12.5");
  });

  it("computes a loss percentage (negative)", () => {
    const cost = subtractDecimals("3600000000", "-400000000"); // 4,000,000,000
    expect(percentString("-400000000", cost, 1)).toBe("-10.0");
  });

  it("detects zero decimals across signs and scales", () => {
    expect(isZeroDecimal("0")).toBe(true);
    expect(isZeroDecimal("-0.000")).toBe(true);
    expect(isZeroDecimal("0.01")).toBe(false);
  });

  it("takes the unsigned magnitude", () => {
    expect(absDecimal("-3.20")).toBe("3.20");
    expect(absDecimal("42")).toBe("42");
  });
});
