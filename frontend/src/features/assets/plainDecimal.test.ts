import { describe, expect, it } from "vitest";
import { plainDecimal } from "./plainDecimal";

describe("plainDecimal", () => {
  it("trims insignificant trailing zeros (and a bare trailing dot)", () => {
    expect(plainDecimal("0.50000000", "en")).toBe("0.5");
    expect(plainDecimal("12.500", "en")).toBe("12.5");
    expect(plainDecimal("2.000", "en")).toBe("2");
    expect(plainDecimal("2.", "en")).toBe("2");
    expect(plainDecimal("150", "en")).toBe("150");
  });

  it("preserves ALL significant digits of an 8-dp crypto amount (never truncates)", () => {
    // formatMoney would round to the currency's places; plainDecimal must not.
    expect(plainDecimal("0.12345678", "en")).toBe("0.12345678");
    expect(plainDecimal("1.00000001", "en")).toBe("1.00000001");
  });

  it("digit-localizes to Persian numerals with the Arabic decimal separator in fa", () => {
    expect(plainDecimal("12.5", "fa")).toBe("۱۲٫۵");
    expect(plainDecimal("150", "fa")).toBe("۱۵۰");
    expect(plainDecimal("0.5", "fa")).toBe("۰٫۵");
  });

  it("returns an empty string for a null (never-priced) quantity", () => {
    expect(plainDecimal(null, "en")).toBe("");
    expect(plainDecimal(null, "fa")).toBe("");
    expect(plainDecimal("", "en")).toBe("");
  });

  it("normalizes a leading bare dot and a trimmed-to-zero sign", () => {
    expect(plainDecimal(".5", "en")).toBe("0.5");
    expect(plainDecimal("-0.00", "en")).toBe("0");
  });
});
