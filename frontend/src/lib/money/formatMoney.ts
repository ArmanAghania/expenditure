import { toPersianDigits } from "../date/persianDigits";

export type CurrencyCode = "IRR" | "USD" | "EUR" | "XAU";
export type SupportedLocale = "en" | "fa";

// Per-currency fractional digit counts, per 03-UI-SPEC.md's Numeral & Locale
// Display Rules table. Exported so the Accounts dialog (Plan 03-04) can reuse
// the same precision table for input validation instead of hardcoding a
// second copy.
export const CURRENCY_DECIMAL_PLACES: Record<CurrencyCode, number> = {
  IRR: 0,
  USD: 2,
  EUR: 2,
  XAU: 3,
};

// English display uses a prefix before the numeral: code-form currencies
// (IRR/XAU) get a trailing space before the number; symbol-form currencies
// (USD/EUR) have no space.
const CURRENCY_PREFIX_EN: Record<CurrencyCode, string> = {
  IRR: "IRR ",
  USD: "$",
  EUR: "€",
  XAU: "XAU ",
};

// Persian display always places the numeral first, then a space, then the
// label word.
const CURRENCY_LABEL_FA: Record<CurrencyCode, string> = {
  IRR: "ریال",
  USD: "دلار",
  EUR: "یورو",
  XAU: "طلا",
};

const GROUPING_SEPARATOR: Record<SupportedLocale, string> = {
  en: ",",
  fa: "٬", // U+066C Arabic thousands separator
};

const DECIMAL_SEPARATOR: Record<SupportedLocale, string> = {
  en: ".",
  fa: "٫", // U+066B Arabic decimal separator
};

// Groups a run of ASCII digits into runs of 3 from the right, e.g.
// "1250000" -> "1,250,000". String/regex only -- never a numeric coercion.
function groupIntegerDigits(digits: string, separator: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, separator);
}

/**
 * Decimal-string-safe money display utility. `value` is always a decimal
 * string (e.g. "1250000", "1250.5", "-42.10") -- never a number. This
 * function never coerces `value` to a JS numeric type or hands it to a
 * locale-numeral formatting API (see research/PITFALLS.md Pitfall 1 --
 * money never touches a float, including at display time). Thousands-
 * grouping is done via regex on the string's integer part only.
 */
export function formatMoney(
  value: string,
  currency: CurrencyCode,
  locale: SupportedLocale,
): string {
  const decimalPlaces = CURRENCY_DECIMAL_PLACES[currency];

  let sign = "";
  let unsigned = value;
  if (unsigned.startsWith("-")) {
    sign = "-";
    unsigned = unsigned.slice(1);
  } else if (unsigned.startsWith("+")) {
    unsigned = unsigned.slice(1);
  }

  const [rawIntPart, rawFracPart = ""] = unsigned.split(".");
  const intPart = rawIntPart === "" ? "0" : rawIntPart;

  // Pad or truncate the fractional part to the currency's decimal-place
  // count, regardless of how many decimal digits `value` actually carries.
  const fracPart =
    decimalPlaces > 0 ? rawFracPart.padEnd(decimalPlaces, "0").slice(0, decimalPlaces) : "";

  const groupedIntPart = groupIntegerDigits(intPart, GROUPING_SEPARATOR[locale]);
  const numeralCore =
    decimalPlaces > 0 ? `${groupedIntPart}${DECIMAL_SEPARATOR[locale]}${fracPart}` : groupedIntPart;

  if (locale === "fa") {
    const numeral = toPersianDigits(`${sign}${numeralCore}`);
    return `${numeral} ${CURRENCY_LABEL_FA[currency]}`;
  }

  return `${sign}${CURRENCY_PREFIX_EN[currency]}${numeralCore}`;
}
