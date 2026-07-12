// Single source of truth for the curated 4-option currency list (IRR/USD/EUR/XAU),
// per 03-CONTEXT.md D-02: "reuse, don't duplicate" the currency choices, now
// applying at the frontend layer too. The labelKeys deliberately keep pointing
// at the existing settings:currency* i18n keys (already translated in both
// locales) rather than duplicating them into another namespace -- same
// underlying option list, same translated labels, single source of truth for
// both the option array AND its translated text.
export const CURRENCY_OPTIONS = [
  { code: "IRR", labelKey: "settings:currencyIRR" },
  { code: "USD", labelKey: "settings:currencyUSD" },
  { code: "EUR", labelKey: "settings:currencyEUR" },
  { code: "XAU", labelKey: "settings:currencyXAU" },
] as const;
