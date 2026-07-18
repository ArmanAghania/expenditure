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

/**
 * Per-currency amount input pattern, enforcing the same decimal-place limit
 * CURRENCY_DECIMAL_PLACES uses for display -- an amount can't be entered with
 * more precision than its currency shows (03-UI-SPEC.md line 146).
 *
 * "signed" (default) matches the original AccountsPage opening-balance
 * behavior (optional leading minus). "unsigned" is for transaction amounts:
 * the wire format is a positive decimal string + `kind` (04-RESEARCH.md
 * Pitfall 5), so the input never accepts a sign at all.
 */
export function amountPatternFor(
  currency: CurrencyCode,
  sign: "signed" | "unsigned" = "signed",
): RegExp {
  const places = CURRENCY_DECIMAL_PLACES[currency];
  const lead = sign === "signed" ? "-?" : "";
  return places > 0
    ? new RegExp(`^${lead}\\d+(\\.\\d{1,${places}})?$`)
    : new RegExp(`^${lead}\\d+$`);
}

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
 * Rounds an unsigned decimal value (given as separate integer-digit and
 * fractional-digit strings) to `decimalPlaces` digits, using round-half-up.
 * Pure string/BigInt arithmetic -- never coerces the value to `Number`, so
 * arbitrarily large/precise decimal strings never lose precision the way
 * `Number()`/`parseFloat()` would (see research/PITFALLS.md Pitfall 1).
 * Handles carry-over into the integer part (e.g. "9.995" -> "10.00" at
 * 2 places, or "50.999" -> "51" at 0 places).
 */
function roundUnsignedDecimal(
  intPart: string,
  rawFracPart: string,
  decimalPlaces: number,
): { intPart: string; fracPart: string } {
  const truncatedFrac = rawFracPart.padEnd(decimalPlaces, "0").slice(0, decimalPlaces);
  const roundingDigit = rawFracPart.padEnd(decimalPlaces + 1, "0")[decimalPlaces];

  if (roundingDigit < "5") {
    return { intPart, fracPart: truncatedFrac };
  }

  // Round up: increment the combined integer+fraction digit string by 1,
  // then re-split it back into integer/fraction parts. BigInt is exact for
  // arbitrarily long digit strings, unlike Number.
  const incremented = (BigInt(intPart + truncatedFrac) + 1n)
    .toString()
    .padStart(intPart.length + decimalPlaces, "0");

  if (decimalPlaces === 0) {
    return { intPart: incremented, fracPart: "" };
  }
  return {
    intPart: incremented.slice(0, -decimalPlaces) || "0",
    fracPart: incremented.slice(-decimalPlaces),
  };
}

/**
 * Decimal-string-safe money display utility. `value` is always a decimal
 * string (e.g. "1250000", "1250.5", "-42.10") -- never a number. This
 * function never coerces `value` to a JS numeric type or hands it to a
 * locale-numeral formatting API (see research/PITFALLS.md Pitfall 1 --
 * money never touches a float, including at display time). Thousands-
 * grouping is done via regex on the string's integer part only.
 *
 * `value` may be `null`/`undefined`/`""` when the backend could not pivot the
 * figure to the display currency (a non-IRR user with no FX snapshot -- the
 * "degrade to null, never crash" contract, CR-01). In that case a neutral
 * em-dash placeholder is returned so NO caller can crash on a null money value.
 */
const NO_VALUE_PLACEHOLDER = "—";

export function formatMoney(
  value: string | null | undefined,
  currency: CurrencyCode,
  locale: SupportedLocale,
): string {
  if (value == null || value === "") {
    return NO_VALUE_PLACEHOLDER;
  }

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
  const unroundedIntPart = rawIntPart === "" ? "0" : rawIntPart;

  // Round (never truncate) the fractional part to the currency's
  // decimal-place count, regardless of how many decimal digits `value`
  // actually carries -- excess precision must be rounded into what's
  // displayed, not silently dropped (e.g. "50.999" IRR -> "51", not "50").
  const { intPart, fracPart } = roundUnsignedDecimal(unroundedIntPart, rawFracPart, decimalPlaces);

  const groupedIntPart = groupIntegerDigits(intPart, GROUPING_SEPARATOR[locale]);
  const numeralCore =
    decimalPlaces > 0 ? `${groupedIntPart}${DECIMAL_SEPARATOR[locale]}${fracPart}` : groupedIntPart;

  if (locale === "fa") {
    const numeral = toPersianDigits(`${sign}${numeralCore}`);
    return `${numeral} ${CURRENCY_LABEL_FA[currency]}`;
  }

  return `${sign}${CURRENCY_PREFIX_EN[currency]}${numeralCore}`;
}
