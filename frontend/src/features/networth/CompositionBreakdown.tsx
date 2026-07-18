import { Box, Card, Divider, Stack, Typography } from "@mui/material";
import type { SvgIconComponent } from "@mui/icons-material";
import AccountBalance from "@mui/icons-material/AccountBalance";
import CurrencyExchange from "@mui/icons-material/CurrencyExchange";
import Toll from "@mui/icons-material/Toll";
import CurrencyBitcoin from "@mui/icons-material/CurrencyBitcoin";
import CandlestickChart from "@mui/icons-material/CandlestickChart";
import Apartment from "@mui/icons-material/Apartment";
import ReceiptLong from "@mui/icons-material/ReceiptLong";
import Payments from "@mui/icons-material/Payments";
import { useTranslation } from "react-i18next";
import { formatMoney, type CurrencyCode } from "../../lib/money/formatMoney";
import { useLocale } from "../locale/LocaleProvider";
import type { NetWorthBreakdownRow } from "../../lib/api/useNetWorth";

// CompositionBreakdown (D-09, UI-SPEC §2c) -- the signed decomposition that makes the
// +assets / -liabilities math legible. Sign IS the message, so the existing Positive/Attention
// pair colors each contribution (assets +Positive / liabilities -Attention) -- the same
// justification class as the Phase-8 gain/loss delta, NOT a colorize-everything expansion
// (Note #2). No new hex (T-10-newhex). Every figure via formatMoney on the decimal STRING;
// the sign is decided from the string, never via numeric coercion (T-10-precision-fe). Exact-zero rows are
// omitted; an empty group shows its none* line. The signed run is <bdi>-wrapped for RTL.

// The breakdown-key -> verified @mui/icons-material glyph map (export names confirmed in-container).
const GLYPHS: Record<string, SvgIconComponent> = {
  accounts: AccountBalance,
  currency: CurrencyExchange,
  gold: Toll,
  crypto: CurrencyBitcoin,
  tse: CandlestickChart,
  manual: Apartment,
  chequesReceivable: ReceiptLong,
  chequesPayable: ReceiptLong,
  installmentDebt: Payments,
};

// Group membership: receivables INCREASE net worth (Assets, +); payables + debt DECREASE it
// (Liabilities, -). The color follows the value's actual string sign, not the group.
const ASSET_KEYS = [
  "accounts",
  "currency",
  "gold",
  "crypto",
  "tse",
  "manual",
  "chequesReceivable",
];
const LIABILITY_KEYS = ["chequesPayable", "installmentDebt"];

// A zero contribution as a STRING (never numeric coercion): "0" / "0.00" / "-0" / "+0.0" all count.
// A NULL amount is NOT a zero -- it is an unconvertible-but-present value (the FX pivot is missing,
// CR-01); the row is kept and rendered with a neutral em-dash, never dropped and never crashed on.
function isZeroAmount(amount: string | null): boolean {
  return amount != null && /^[+-]?0*(\.0*)?$/.test(amount.trim());
}

export type CompositionBreakdownProps = {
  breakdown: NetWorthBreakdownRow[];
  defaultCurrency: CurrencyCode;
  /** Optional reconciling total echoed at the foot (non-blocking, UI-SPEC §2c). May be null (CR-01). */
  total?: string | null;
};

export function CompositionBreakdown({
  breakdown,
  defaultCurrency,
  total,
}: CompositionBreakdownProps) {
  const { t } = useTranslation("networth");
  const { locale } = useLocale();

  const byKey = new Map(breakdown.map((r) => [r.key, r]));

  const rowsFor = (keys: string[]) =>
    keys
      .map((key) => byKey.get(key))
      .filter((r): r is NetWorthBreakdownRow => r != null && !isZeroAmount(r.amount));

  const assetRows = rowsFor(ASSET_KEYS);
  const liabilityRows = rowsFor(LIABILITY_KEYS);

  const renderRow = (row: NetWorthBreakdownRow) => {
    const Glyph = GLYPHS[row.key];
    // Sign from the STRING. formatMoney renders the "-" on negatives; positive rows get a
    // display-layer leading "+" (like the Phase-8 gain delta). Color = Positive / Attention.
    // A NULL amount (missing FX pivot, CR-01) is neither +/- : it renders as a neutral em-dash
    // in text.secondary, never signed and never crashed on by a string method.
    const isNegative = row.amount != null && row.amount.trim().startsWith("-");
    const money = formatMoney(row.amount, defaultCurrency, locale);
    const signed = row.amount == null ? money : isNegative ? money : `+${money}`;
    const color =
      row.amount == null ? "text.secondary" : isNegative ? "error.main" : "success.main";
    return (
      <Box
        key={row.key}
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 0.5,
        }}
      >
        {/* Logical start: glyph + label. */}
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, minWidth: 0 }}>
          {Glyph && <Glyph fontSize="small" sx={{ color: "text.secondary" }} />}
          <Typography variant="body2">
            {t(`breakdown.${row.key}` as `breakdown.${string}`)}
          </Typography>
        </Box>
        {/* Logical end: the signed contribution. */}
        <Typography variant="body2" sx={{ color, flexShrink: 0 }}>
          <bdi>{signed}</bdi>
        </Typography>
      </Box>
    );
  };

  const renderGroup = (
    headingKey: "breakdown.assets" | "breakdown.liabilities",
    noneKey: "breakdown.noneAssets" | "breakdown.noneLiabilities",
    rows: NetWorthBreakdownRow[],
  ) => (
    <Stack spacing={1}>
      {/* Neutral Body-role group header. */}
      <Typography variant="body1">{t(headingKey)}</Typography>
      {rows.length > 0 ? (
        rows.map(renderRow)
      ) : (
        <Typography variant="body2" color="text.secondary">
          {t(noneKey)}
        </Typography>
      )}
    </Stack>
  );

  return (
    <Card sx={{ p: 3, bgcolor: "grey.100" }}>
      <Stack spacing={2}>
        <Typography variant="h6" component="h2">
          {t("breakdown.heading")}
        </Typography>
        {renderGroup("breakdown.assets", "breakdown.noneAssets", assetRows)}
        {renderGroup("breakdown.liabilities", "breakdown.noneLiabilities", liabilityRows)}
        {total != null && (
          <>
            <Divider />
            <Typography variant="body2" color="text.secondary" sx={{ textAlign: "end" }}>
              <bdi>{t("breakdown.total", { amount: formatMoney(total, defaultCurrency, locale) })}</bdi>
            </Typography>
          </>
        )}
      </Stack>
    </Card>
  );
}
