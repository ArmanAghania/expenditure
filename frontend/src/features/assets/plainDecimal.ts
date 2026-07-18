import { toPersianDigits } from "../../lib/date/persianDigits";

// plainDecimal (UI-SPEC §Numeral rule / D-01/D-02) -- the ONE net-new numeral
// rule of Phase 9. Gold grams/coins, crypto coin amounts, and بورس share counts
// are QUANTITIES in a natural unit, NOT currency: they must render as a plain
// digit-localized decimal + a unit token, and must NEVER pass through formatMoney
// (which rounds to a currency's decimal places -- an 8-dp crypto amount would be
// silently truncated, T-09-precision). The default_currency VALUE still uses
// formatMoney; plainDecimal is only ever applied to the quantity line.
//
// Discipline: this is display-only STRING localization -- it never coerces the
// value to a JS float (which would lose precision on a long crypto decimal), so
// every significant fractional digit survives; only trailing zeros (and a bare
// trailing dot) are trimmed for a clean read.

/**
 * Localize a raw decimal STRING for display: trim insignificant trailing zeros
 * (and any resulting trailing dot), swap in the locale's decimal separator, and
 * digit-localize to Persian numerals when `locale === "fa"` (ASCII otherwise).
 * Preserves ALL significant fractional digits (crypto 8dp is never clamped).
 * Returns "" for a null quantity (a never-priced holding, no crash).
 */
export function plainDecimal(raw: string | null, locale: string): string {
  if (raw == null) return "";
  const trimmed = raw.trim();
  if (trimmed === "") return "";

  const negative = trimmed.startsWith("-");
  const unsigned = trimmed.replace(/^[+-]/, "");
  const [rawIntPart = "", rawFracPart = ""] = unsigned.split(".");
  const intPart = rawIntPart === "" ? "0" : rawIntPart;
  // String-only trailing-zero trim -- NO rounding, NO Number coercion.
  const fracPart = rawFracPart.replace(/0+$/, "");

  // Drop a "-0"/"-0.0" style sign that trimmed down to nothing.
  const isZero = intPart.replace(/0/g, "") === "" && fracPart === "";
  const sign = negative && !isZero ? "-" : "";

  const separator = locale === "fa" ? "٫" : "."; // U+066B Arabic decimal
  const core = fracPart ? `${intPart}${separator}${fracPart}` : intPart;
  const signed = `${sign}${core}`;

  return locale === "fa" ? toPersianDigits(signed) : signed;
}
