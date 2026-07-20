// Minimal BigInt-backed decimal-string arithmetic for the currency-holding row.
//
// The 08-04 API serves value/value_irr/gain as decimal STRINGS but does NOT
// expose the per-unit FX rate or the gain percentage as fields. The row derives
// them here -- the rate line (value_irr / quantity) and the gain percentage
// (gain / cost) -- WITHOUT ever coercing money to a JS float. Every operation is
// exact BigInt math on the scaled digit strings, so precision is never lost the
// way Number()/parseFloat() would (T-08-precision / Pitfall 1). Promoted to
// lib/money/ (alongside formatMoney) now that multiple features consume it (D-04).

type Parsed = { sign: bigint; digits: bigint; scale: number };

// Parse a plain decimal string ("-4500.250") into a signed integer digit-run
// plus its fractional scale. No Number() -- BigInt is exact for any length.
function parse(input: string): Parsed {
  const trimmed = input.trim();
  const sign = trimmed.startsWith("-") ? -1n : 1n;
  const unsigned = trimmed.replace(/^[-+]/, "");
  const [intPart = "0", fracPart = ""] = unsigned.split(".");
  const digits = BigInt(`${intPart || "0"}${fracPart}`);
  return { sign, digits, scale: fracPart.length };
}

// Re-assemble a signed scaled BigInt into a plain decimal string.
function fromScaled(value: bigint, scale: number): string {
  const negative = value < 0n;
  const abs = (negative ? -value : value).toString().padStart(scale + 1, "0");
  const cut = abs.length - scale;
  const intPart = abs.slice(0, cut) || "0";
  const out = scale > 0 ? `${intPart}.${abs.slice(cut)}` : intPart;
  return negative && out.replace(/[0.]/g, "") !== "" ? `-${out}` : out;
}

/** a - b, exact, as a decimal string. */
export function subtractDecimals(a: string, b: string): string {
  const pa = parse(a);
  const pb = parse(b);
  const scale = Math.max(pa.scale, pb.scale);
  const av = pa.sign * pa.digits * 10n ** BigInt(scale - pa.scale);
  const bv = pb.sign * pb.digits * 10n ** BigInt(scale - pb.scale);
  return fromScaled(av - bv, scale);
}

// Toggle the leading sign of a signed decimal string — pure string work, no
// coercion. "-4.5" -> "4.5", "4.5" -> "-4.5". Promoted from LedgerBand.tsx (D-04)
// so addDecimals below can single-source the money-add helper.
function negate(value: string): string {
  const t = value.trim();
  return t.startsWith("-") ? t.slice(1) : `-${t}`;
}

/**
 * a + b, exact, as a decimal string — a - (-b) via the BigInt-backed
 * subtractDecimals (never a JS float). The D-01 forecast gold total row and the
 * Goals money aggregate need decimal-exact addition on large IRR; promoted here
 * from the private LedgerBand.tsx copy so every feature single-sources it.
 */
export function addDecimals(a: string, b: string): string {
  return subtractDecimals(a, negate(b));
}

/**
 * a / b to `places` decimals, round-half-up. Returns "0" when b is zero (a
 * degenerate row can't produce a rate/percent, so it degrades quietly).
 */
export function divideDecimals(a: string, b: string, places: number): string {
  const pa = parse(a);
  const pb = parse(b);
  const denom = pb.sign * pb.digits;
  if (denom === 0n) return "0";
  const numer = pa.sign * pa.digits;
  // (a/10^pa.scale) / (b/10^pb.scale), scaled up by 10^(places+1) for a guard
  // digit, then half-up rounded on that guard digit.
  const scaledNum = numer * 10n ** BigInt(pb.scale + places + 1);
  const scaledDen = denom * 10n ** BigInt(pa.scale);
  let scaled = scaledNum / scaledDen;
  const guard = ((scaled % 10n) + 10n) % 10n;
  scaled /= 10n;
  if (guard >= 5n) scaled += scaled < 0n ? -1n : 1n;
  return fromScaled(scaled, places);
}

/**
 * (part / whole) * 100 to `places` decimals, round-half-up -- the gain/loss
 * percentage. `part` and `whole` must be in the SAME currency (the row passes
 * gain and cost, both IRR) so the ratio is currency-consistent regardless of
 * the display currency. Returns "0" when whole is zero.
 */
export function percentString(part: string, whole: string, places = 1): string {
  const pp = parse(part);
  const pw = parse(whole);
  const denom = pw.sign * pw.digits;
  if (denom === 0n) return "0";
  const numer = pp.sign * pp.digits;
  const scaledNum =
    numer * 10n ** BigInt(pw.scale) * 100n * 10n ** BigInt(places + 1);
  const scaledDen = denom * 10n ** BigInt(pp.scale);
  let scaled = scaledNum / scaledDen;
  const guard = ((scaled % 10n) + 10n) % 10n;
  scaled /= 10n;
  if (guard >= 5n) scaled += scaled < 0n ? -1n : 1n;
  return fromScaled(scaled, places);
}

/** True when a decimal string is exactly zero (any sign / scale). */
export function isZeroDecimal(value: string): boolean {
  return parse(value).digits === 0n;
}

/** The unsigned magnitude of a decimal string ("-3.20" -> "3.20"). */
export function absDecimal(value: string): string {
  return value.replace(/^-/, "");
}
