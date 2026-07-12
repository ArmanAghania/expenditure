import { describe, expect, it } from "vitest";
import { toPersianDigits, toEnglishDigits } from "./persianDigits";

describe("persianDigits", () => {
  it("converts ASCII digits to Persian digits", () => {
    expect(toPersianDigits(1403)).toBe("۱۴۰۳");
    expect(toPersianDigits("2026")).toBe("۲۰۲۶");
  });

  it("normalizes Persian digits back to ASCII", () => {
    expect(toEnglishDigits("۱۴۰۳")).toBe("1403");
  });

  it("normalizes Arabic-Indic digits back to ASCII", () => {
    expect(toEnglishDigits("٠٩")).toBe("09");
  });
});
