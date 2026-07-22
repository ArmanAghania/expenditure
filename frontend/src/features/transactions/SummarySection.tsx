import { Alert, Box, Chip, CircularProgress, Paper, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import {
  useTransactionsSummaryQuery,
  type TransactionFilters,
} from "../../lib/api/useTransactions";
import { formatMoney, type CurrencyCode } from "../../lib/money/formatMoney";
import { useLocale } from "../locale/LocaleProvider";

// TXN-05/INCOME-02 reporting summary (UI-SPEC §2b): two panels -- Spending by
// category / Income by source -- each grouped PER CURRENCY with independent
// proportion math and NO blended/converted total anywhere (D-06/D-07;
// conversion is Phase 10's job). Transfers never appear: the API excludes
// them by kind, and this component never re-derives them.

export type SummarySectionProps = {
  filters: TransactionFilters;
};

type SummaryRow = { name: string; total: string };

function SummaryPanel({
  heading,
  emptyCopy,
  groups,
  isLoading,
  isError,
}: {
  heading: string;
  emptyCopy: string;
  groups: { [currency: string]: SummaryRow[] } | undefined;
  isLoading: boolean;
  isError: boolean;
}) {
  const { t } = useTranslation(["common"]);
  const { locale } = useLocale();

  const currencies = groups ? Object.keys(groups) : [];

  return (
    <Paper sx={{ p: 3, flex: 1, minWidth: 0 }}>
      <Typography variant="h6" gutterBottom>
        {heading}
      </Typography>

      {isLoading && (
        <Box sx={{ display: "flex", justifyContent: "center", py: 3 }}>
          <CircularProgress size={28} />
        </Box>
      )}

      {isError && !isLoading && <Alert severity="error">{t("common:genericError")}</Alert>}

      {!isLoading && !isError && currencies.length === 0 && (
        <Typography variant="body2" sx={{ textAlign: "center", py: 3, color: "text.secondary" }}>
          {emptyCopy}
        </Typography>
      )}

      {!isLoading &&
        !isError &&
        currencies.map((currency) => {
          const rows = groups![currency];
          // presentation-only ratio; never a rendered money value (Pitfall 5)
          const groupMax = Math.max(...rows.map((row) => parseFloat(row.total)));
          return (
            <Box key={currency} sx={{ mb: 2 }}>
              <Chip
                label={<bdi>{currency}</bdi>}
                variant="outlined"
                size="small"
                sx={{ mb: 1 }}
              />
              {rows.map((row) => {
                // presentation-only ratio; never a rendered money value (Pitfall 5)
                const ratio = groupMax > 0 ? (parseFloat(row.total) / groupMax) * 100 : 0;
                return (
                  <Box
                    key={row.name}
                    sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1 }}
                  >
                    <Typography variant="body2" sx={{ flex: "0 0 35%", minWidth: 0 }} noWrap>
                      {row.name}
                    </Typography>
                    {/* Proportion bar (SP-6): the track is the neutral leaf
                        hairline tone; the fill is the turq data-series token
                        (never gold, never accent-alarm). Normal-flow width %
                        -> the fill anchors to inline-start and auto-flips under
                        RTL. The width is GEOMETRY only (the sanctioned parseFloat
                        below), never a rendered money value. */}
                    <Box
                      aria-hidden
                      sx={{ flex: 1, height: 8, bgcolor: "leaf.main", borderRadius: 1 }}
                    >
                      <Box
                        data-testid="proportion-bar-fill"
                        sx={{ height: 8, bgcolor: "turq.main", borderRadius: 1 }}
                        style={{ width: `${ratio}%` }}
                      />
                    </Box>
                    <Typography variant="body1" sx={{ flex: "0 0 auto", textAlign: "end" }}>
                      <bdi>{formatMoney(row.total, currency as CurrencyCode, locale)}</bdi>
                    </Typography>
                  </Box>
                );
              })}
            </Box>
          );
        })}
    </Paper>
  );
}

export function SummarySection({ filters }: SummarySectionProps) {
  const { t } = useTranslation(["transactions"]);
  // D-09: the SAME filter state feeding the list feeds this query -- the
  // shared toQueryString serialization lives inside the hook.
  const { data, isLoading, isError } = useTransactionsSummaryQuery(filters);

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: { xs: "column", md: "row" },
        gap: 3,
        mb: 4,
      }}
    >
      <SummaryPanel
        heading={t("transactions:summarySpendHeading")}
        emptyCopy={t("transactions:summarySpendEmpty")}
        groups={data?.spend_by_category}
        isLoading={isLoading}
        isError={isError}
      />
      <SummaryPanel
        heading={t("transactions:summaryIncomeHeading")}
        emptyCopy={t("transactions:summaryIncomeEmpty")}
        groups={data?.income_by_source}
        isLoading={isLoading}
        isError={isError}
      />
    </Box>
  );
}
