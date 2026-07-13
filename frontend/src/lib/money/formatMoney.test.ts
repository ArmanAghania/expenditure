import { describe, expect, it } from "vitest";
import { amountPatternFor, formatMoney } from "./formatMoney";

describe("formatMoney", () => {
  it.each([
    ["1250000", "IRR", "en", "IRR 1,250,000"],
    ["1250000", "IRR", "fa", "۱٬۲۵۰٬۰۰۰ ریال"],
    ["1250", "USD", "en", "$1,250.00"],
    ["1250", "USD", "fa", "۱٬۲۵۰٫۰۰ دلار"],
    ["1250", "EUR", "en", "€1,250.00"],
    ["1250", "EUR", "fa", "۱٬۲۵۰٫۰۰ یورو"],
    ["1.75", "XAU", "en", "XAU 1.750"],
    ["1.75", "XAU", "fa", "۱٫۷۵۰ طلا"],
    ["-42.10", "USD", "en", "-$42.10"],
    ["0", "IRR", "en", "IRR 0"],
    // Rounding (not truncating) excess fractional precision -- CR-01.
    ["50.999", "IRR", "en", "IRR 51"],
    ["100.567", "USD", "en", "$100.57"],
    ["100.564", "USD", "en", "$100.56"],
    ["9.995", "USD", "en", "$10.00"],
    ["0.005", "USD", "en", "$0.01"],
    ["1.7505", "XAU", "en", "XAU 1.751"],
    ["-50.999", "IRR", "en", "-IRR 51"],
  ] as const)(
    "formatMoney(%s, %s, %s) -> %s",
    (value, currency, locale, expected) => {
      expect(formatMoney(value, currency, locale)).toBe(expected);
    },
  );
});

describe("amountPatternFor", () => {
  it.each([
    // signed (default): original AccountsPage opening-balance behavior
    ["IRR", "signed", "1250000", true],
    ["IRR", "signed", "-1250000", true],
    ["IRR", "signed", "50.5", false], // IRR has 0 decimal places
    ["USD", "signed", "100.56", true],
    ["USD", "signed", "-100.56", true],
    ["USD", "signed", "100.567", false], // too many places
    ["XAU", "signed", "1.750", true],
    ["XAU", "signed", "1.7501", false],
    // unsigned: transaction amounts -- wire is positive + kind (Pitfall 5)
    ["IRR", "unsigned", "1250000", true],
    ["IRR", "unsigned", "-1250000", false], // sign never accepted
    ["USD", "unsigned", "100.56", true],
    ["USD", "unsigned", "-100.56", false],
    ["USD", "unsigned", "100.567", false],
    ["IRR", "unsigned", "50.5", false],
  ] as const)(
    "amountPatternFor(%s, %s).test(%s) -> %s",
    (currency, sign, value, expected) => {
      expect(amountPatternFor(currency, sign).test(value)).toBe(expected);
    },
  );

  it("defaults to the signed variant", () => {
    expect(amountPatternFor("USD").test("-42.10")).toBe(true);
  });
});
