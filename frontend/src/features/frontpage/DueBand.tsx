import { useState } from "react";
import { Alert, Box, Button, Chip, Paper, Stack, Typography } from "@mui/material";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutlined";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { Stamp, type StampTone } from "../../components/almanac";
import type { Upcoming, UpcomingRow } from "../../lib/api/useUpcoming";
import { useChequesQuery } from "../../lib/api/useCheques";
import { useRecurringItemsQuery, useOccurrencesQuery } from "../../lib/api/useRecurring";
import { useUserSettingsQuery } from "../../lib/api/useUserSettings";
import { formatMoney, type CurrencyCode } from "../../lib/money/formatMoney";
import { apiToDateObject } from "../../lib/date/apiDate";
import { useCalendarConfig, type CalendarPref } from "../../lib/date/dateAdapter";
import { useLocale } from "../locale/LocaleProvider";
import { MarkCashedPaidDialog } from "../shared/MarkCashedPaidDialog";

// DueBand (UISC-01, 15-UI-SPEC §H) -- folds the dashboard's upcoming/overdue/expected content
// onto the front page as garnet Stamp callouts + a compact due ledger. Presentational: the
// obligations arrive via props (the assembly, 15-06, owns useUpcomingQuery); the mark-cashed /
// mark-paid quick actions are PRESERVED VERBATIM by reusing the shared MarkCashedPaidDialog
// launchers (non-destructive status transitions, NOT deletes -- no destructive-confirm path).
//
// The neutral per-currency Expected strip keeps its "not reflected in your balances" caption and
// NEVER blends currencies (D-03); a pending figure appears only when it is genuinely non-zero
// (a pure-string test, never a numeric coercion). Both lists empty → the genuinely-positive
// "all caught up" empty state; isError → the shared error idiom. Dates format through the Jalali
// display pipeline (apiToDateObject + useCalendarConfig); amounts through formatMoney.
export type DueBandProps = {
  /** The combined upcoming/overdue/expected feed (useUpcomingQuery), or undefined while loading. */
  upcoming: Upcoming | undefined;
  /** The query error flag → the shared error idiom (never a blank list). */
  isError: boolean;
};

// A decimal string carries a real (non-zero) value iff it contains a non-zero digit -- a pure
// string test that never coerces money to a JS number (Pitfall 1). The backend emits "0" on the
// unused side, which we hide (a figure appears only when there is a pending cheque).
function isNonZeroAmount(value: string): boolean {
  return /[1-9]/.test(value);
}

type MarkResult = {
  onRecorded: (sourceType: "cheque" | "occurrence") => void;
  onError: (message: "invalidTransition" | "recordError") => void;
};

// Resolves a cheque row (which carries only the cheque id) into the full Cheque from the cache and
// mounts the shared confirm dialog. Rendered only while a cheque mark action is active. Mirrors
// UpcomingDuePage verbatim so the mark-cashed behavior is byte-identical on the front page.
function ChequeMarkLauncher({
  chequeId,
  onClose,
  onRecorded,
  onError,
}: { chequeId: number; onClose: () => void } & MarkResult) {
  const { data: cheques = [] } = useChequesQuery();
  const cheque = cheques.find((c) => c.id === chequeId);
  if (!cheque) return null; // cache not ready yet -- opens once resolved.
  return (
    <MarkCashedPaidDialog
      open
      onClose={onClose}
      source={{ type: "cheque", cheque }}
      onRecorded={onRecorded}
      onError={onError}
    />
  );
}

// Resolves an occurrence row into its full Occurrence + parent RecurringItem (WR-02: matched by
// the parent recurring_item id, never by name). Mirrors UpcomingDuePage's mark-paid launcher.
function OccurrenceMarkLauncher({
  row,
  onClose,
  onRecorded,
  onError,
}: { row: UpcomingRow; onClose: () => void } & MarkResult) {
  const { data: items = [] } = useRecurringItemsQuery();
  const item = items.find((i) => i.id === row.recurring_item);
  const { data: occurrences = [] } = useOccurrencesQuery(item?.id ?? -1);
  const occurrence = occurrences.find((o) => o.id === row.id);
  if (!item || !occurrence) return null; // caches not ready yet.
  return (
    <MarkCashedPaidDialog
      open
      onClose={onClose}
      source={{ type: "occurrence", occurrence, item }}
      onRecorded={onRecorded}
      onError={onError}
    />
  );
}

export function DueBand({ upcoming, isError }: DueBandProps) {
  const { t } = useTranslation(["frontpage", "dashboard", "cheques", "common"]);
  const { locale } = useLocale();
  const { data: settings } = useUserSettingsQuery();
  const navigate = useNavigate();

  const calendarPref: CalendarPref =
    settings?.calendar_pref ?? (locale === "fa" ? "jalali" : "gregorian");
  const { calendar, locale: dateLocale } = useCalendarConfig(calendarPref);

  // A single active mark target -- the row whose quick action opened the shared confirm dialog.
  const [markTarget, setMarkTarget] = useState<UpcomingRow | null>(null);
  const [snackbar, setSnackbar] = useState<
    { message: string; severity: "success" | "info" | "error" } | null
  >(null);

  const money = (value: string, currency: string) =>
    formatMoney(value, currency as CurrencyCode, locale);

  const dueDate = (iso: string): string =>
    apiToDateObject(iso, calendar, dateLocale).format("YYYY/MM/DD");

  const primaryLine = (row: UpcomingRow): string => {
    if (row.type === "cheque") {
      return row.kind === "received"
        ? t("dashboard:fromPayer", { payer: row.name })
        : t("dashboard:toPayee", { payee: row.name });
    }
    return row.name;
  };

  const closeMark = () => setMarkTarget(null);

  const handleRecorded = (sourceType: "cheque" | "occurrence") => {
    setMarkTarget(null);
    setSnackbar({
      message:
        sourceType === "cheque"
          ? t("cheques:confirm.cashedFeedback")
          : t("cheques:confirm.paymentFeedback"),
      severity: "success",
    });
  };

  const handleMarkError = (message: "invalidTransition" | "recordError") => {
    setMarkTarget(null);
    setSnackbar(
      message === "invalidTransition"
        ? { message: t("cheques:invalidTransition"), severity: "info" }
        : { message: t("cheques:confirm.error"), severity: "error" },
    );
  };

  // A due row → its garnet Stamp callout + a compact ledger line + the preserved quick action.
  const renderRow = (row: UpcomingRow, inOverdueGroup: boolean) => {
    const isCheque = row.type === "cheque";
    const isBounced = isCheque && row.status === "bounced";

    // Semantic tone (garnet motif): bounced → bounced, overdue → overdue, upcoming → due.
    const tone: StampTone = isBounced ? "bounced" : inOverdueGroup ? "overdue" : "due";
    const stampLabel = isBounced
      ? t("cheques:statusBounced")
      : inOverdueGroup
        ? t("dashboard:overdueHeading")
        : t("dashboard:upcomingHeading");

    // Quick action (non-destructive): bounced cheque → View (transitions live on /cheques);
    // pending cheque → Mark cashed; unpaid/overdue occurrence → Mark paid.
    const action = isBounced ? (
      <Button variant="outlined" size="small" onClick={() => navigate("/cheques")}>
        {t("dashboard:view")}
      </Button>
    ) : (
      <Button variant="outlined" size="small" onClick={() => setMarkTarget(row)}>
        {isCheque ? t("dashboard:markCashed") : t("dashboard:markPaid")}
      </Button>
    );

    return (
      <Paper key={`${row.type}-${row.id}`} variant="outlined" sx={{ p: 2 }}>
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 2,
            flexWrap: "wrap",
          }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0 }}>
            <Stamp label={stampLabel} tone={tone} />
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="body1" noWrap>
                {primaryLine(row)}
              </Typography>
              <Typography variant="body2" color="text.secondary" noWrap>
                <bdi>{dueDate(row.due_date)}</bdi>
              </Typography>
            </Box>
          </Box>
          <Box sx={{ display: "flex", alignItems: "center", gap: 2, flexShrink: 0 }}>
            {/* Neutral amount (D-03) -- never colored, never balance-styled. */}
            <Typography className="figure" sx={{ textAlign: "end" }}>
              <bdi>{money(row.amount, row.currency)}</bdi>
            </Typography>
            {action}
          </Box>
        </Box>
      </Paper>
    );
  };

  // --- Expected strip (D-03) -------------------------------------------------
  const expected = upcoming?.expected ?? {};
  const expectedEntries = Object.entries(expected).filter(
    ([, figures]) => isNonZeroAmount(figures.incoming) || isNonZeroAmount(figures.outgoing),
  );

  const expectedStrip = (
    <Paper variant="outlined" sx={{ p: 3 }}>
      <Typography variant="body1">{t("dashboard:expectedHeading")}</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        {t("dashboard:expectedCaption")}
      </Typography>
      {expectedEntries.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          {t("dashboard:expectedNone")}
        </Typography>
      ) : (
        <Stack spacing={1}>
          {expectedEntries.map(([currency, figures]) => (
            <Box key={currency} sx={{ display: "flex", alignItems: "center", gap: 2, flexWrap: "wrap" }}>
              <Chip variant="outlined" size="small" label={<bdi>{currency}</bdi>} />
              {isNonZeroAmount(figures.incoming) && (
                <Box>
                  <Typography variant="body2" color="text.secondary" component="span">
                    {t("dashboard:incoming")}
                  </Typography>{" "}
                  {/* Neutral figure (D-03): text.primary, NEVER success green. */}
                  <Typography
                    color="text.primary"
                    component="span"
                    className="figure"
                    data-testid="expected-figure"
                  >
                    <bdi>{money(figures.incoming, currency)}</bdi>
                  </Typography>
                </Box>
              )}
              {isNonZeroAmount(figures.outgoing) && (
                <Box>
                  <Typography variant="body2" color="text.secondary" component="span">
                    {t("dashboard:outgoing")}
                  </Typography>{" "}
                  <Typography
                    color="text.primary"
                    component="span"
                    className="figure"
                    data-testid="expected-figure"
                  >
                    <bdi>{money(figures.outgoing, currency)}</bdi>
                  </Typography>
                </Box>
              )}
            </Box>
          ))}
        </Stack>
      )}
    </Paper>
  );

  // --- Upcoming & due list ---------------------------------------------------
  const overdue = upcoming?.overdue ?? [];
  const upcomingRows = upcoming?.upcoming ?? [];

  const listContent = (() => {
    if (isError) {
      return <Alert severity="error">{t("common:genericError")}</Alert>;
    }
    if (overdue.length === 0 && upcomingRows.length === 0) {
      // The genuinely-positive "all caught up" empty state (nothing overdue or upcoming).
      return (
        <Box sx={{ textAlign: "center", py: 4 }} data-testid="due-empty">
          <CheckCircleOutlineIcon sx={{ fontSize: 48, color: "text.secondary" }} aria-hidden />
          <Typography variant="body1" sx={{ mt: 1 }}>
            {t("dashboard:emptyHeading")}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {t("dashboard:emptyBody")}
          </Typography>
        </Box>
      );
    }
    return (
      <Stack spacing={2}>
        {overdue.length > 0 && (
          <Stack spacing={1}>
            <Typography variant="microLabel" component="div" sx={{ color: "error.main" }}>
              {t("dashboard:overdueHeading")}
            </Typography>
            {overdue.map((row) => renderRow(row, true))}
          </Stack>
        )}
        {upcomingRows.length > 0 && (
          <Stack spacing={1}>
            <Typography variant="microLabel" component="div" sx={{ color: "text.secondary" }}>
              {t("dashboard:upcomingHeading")}
            </Typography>
            {upcomingRows.map((row) => renderRow(row, false))}
          </Stack>
        )}
      </Stack>
    );
  })();

  return (
    <Stack spacing={2}>
      <Typography variant="sectionHeading" component="h2">
        {t("frontpage:heading.due")}
      </Typography>

      {expectedStrip}
      {listContent}

      {markTarget?.type === "cheque" && (
        <ChequeMarkLauncher
          chequeId={markTarget.id}
          onClose={closeMark}
          onRecorded={handleRecorded}
          onError={handleMarkError}
        />
      )}
      {markTarget?.type === "occurrence" && (
        <OccurrenceMarkLauncher
          row={markTarget}
          onClose={closeMark}
          onRecorded={handleRecorded}
          onError={handleMarkError}
        />
      )}

      {snackbar && (
        <Alert severity={snackbar.severity} onClose={() => setSnackbar(null)}>
          {snackbar.message}
        </Alert>
      )}
    </Stack>
  );
}
