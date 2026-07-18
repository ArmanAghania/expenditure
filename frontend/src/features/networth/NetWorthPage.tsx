import { Alert, Box, CircularProgress, Container, Stack, Typography } from "@mui/material";
import AccountBalanceWallet from "@mui/icons-material/AccountBalanceWallet";
import { useTranslation } from "react-i18next";
import { useNetWorthQuery } from "../../lib/api/useNetWorth";
import { useUserSettingsQuery } from "../../lib/api/useUserSettings";
import { type CurrencyCode } from "../../lib/money/formatMoney";
import { HeroTotal } from "./HeroTotal";
import { CompositionBreakdown } from "./CompositionBreakdown";
import { ExportButton } from "./ExportButton";
import { Trend } from "./Trend";

// NetWorthPage (NETW-01 + EXPORT-01, UI-SPEC §2) -- the product's core-payoff screen. It mirrors
// AssetsPage's Container + four visually-distinct states (loading / error / empty / populated) and
// composes the hero total, the 10-08 Trend chart, and the signed composition breakdown, with the
// synchronous ExportButton in the heading end cluster. Money stays a decimal STRING end-to-end
// (the server pre-signs + pre-converts to default_currency); the page does zero arithmetic and
// NEVER blanks the total (D-09). A total of exactly 0 with real underlying data is NOT empty.

// A zero contribution as a STRING (never numeric coercion) -- mirrors CompositionBreakdown.
// A NULL amount is NOT a zero: it is an unconvertible-but-present value (the FX pivot is
// missing, CR-01), so it counts as real data (the hero still renders, showing an em-dash),
// never a crash and never mistaken for "nothing to aggregate".
function isZeroAmount(amount: string | null): boolean {
  return amount != null && /^[+-]?0*(\.0*)?$/.test(amount.trim());
}

export function NetWorthPage() {
  const { t } = useTranslation(["networth", "common"]);
  const { data: settings } = useUserSettingsQuery();
  const defaultCurrency = (settings?.default_currency ?? "IRR") as CurrencyCode;

  const { data, isLoading, isError } = useNetWorthQuery();

  const content = (() => {
    if (isLoading) {
      return (
        <Box sx={{ display: "flex", justifyContent: "center", mt: 6 }}>
          <CircularProgress aria-label={t("loading")} />
        </Box>
      );
    }
    if (isError || !data) {
      return (
        <Box sx={{ mt: 4 }}>
          <Alert severity="error">{t("common:genericError")}</Alert>
        </Box>
      );
    }
    // Empty = nothing to aggregate (no accounts and no assets): the breakdown is absent or every
    // component is exactly zero. A real 0 total WITH data (some nonzero row) renders the hero.
    const hasData = data.breakdown.some((r) => !isZeroAmount(r.amount));
    if (!hasData) {
      return (
        <Box sx={{ textAlign: "center", mt: 6 }}>
          <AccountBalanceWallet sx={{ fontSize: 48, color: "text.secondary" }} />
          <Typography variant="h6" sx={{ mt: 1 }}>
            {t("empty.heading")}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            {t("empty.body")}
          </Typography>
        </Box>
      );
    }
    return (
      <Stack spacing={3} sx={{ mt: 3 }}>
        <HeroTotal
          total={data.total}
          isStale={data.is_stale}
          lastSuccessfulFetchAt={data.last_successful_fetch_at}
          defaultCurrency={defaultCurrency}
        />
        <Trend />
        <CompositionBreakdown breakdown={data.breakdown} defaultCurrency={defaultCurrency} />
      </Stack>
    );
  })();

  return (
    <Container maxWidth="md" sx={{ py: 3 }}>
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 1,
        }}
      >
        <Typography variant="h4">{t("pageHeading")}</Typography>
        <ExportButton />
      </Box>
      {content}
    </Container>
  );
}
