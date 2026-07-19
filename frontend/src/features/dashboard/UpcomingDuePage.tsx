import { useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Container,
  List,
  ListItem,
  Paper,
  Typography,
} from "@mui/material";
import ReceiptLongIcon from "@mui/icons-material/ReceiptLong";
import EventRepeatIcon from "@mui/icons-material/EventRepeat";
import ReportProblemOutlinedIcon from "@mui/icons-material/ReportProblemOutlined";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutlined";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { useUpcomingQuery, type UpcomingRow } from "../../lib/api/useUpcoming";
import { useChequesQuery } from "../../lib/api/useCheques";
import { useRecurringItemsQuery, useOccurrencesQuery } from "../../lib/api/useRecurring";
import { useUserSettingsQuery } from "../../lib/api/useUserSettings";
import { formatMoney, type CurrencyCode } from "../../lib/money/formatMoney";
import { apiToDateObject } from "../../lib/date/apiDate";
import { useCalendarConfig, type CalendarPref } from "../../lib/date/dateAdapter";
import { useLocale } from "../locale/LocaleProvider";
import { MarkCashedPaidDialog } from "../shared/MarkCashedPaidDialog";
import { AchievementsWidget } from "../achievements/AchievementsWidget";
import { useEarnToast } from "../achievements/useEarnToast";
import { dueRelativeTime } from "./dueRelativeTime";
import { Snackbar, AlertTitle } from "@mui/material";

// Combined Upcoming/Due Dashboard (UI-SPEC §2, D-09) -- the authenticated
// landing payoff view. Read-only aggregation across cheques + recurring
// occurrences via useUpcomingQuery (06-07); it mutates nothing except through
// the shared MarkCashedPaidDialog (06-08) launched by a row's quick action.
//
// D-03 discipline enforced VISUALLY here: the Expected strip shows per-currency
// Incoming/Outgoing pending-cheque figures in NEUTRAL text (never success green,
// never balance-styled) with the "not reflected in your balances" caption, and
// currencies are NEVER blended (each currency renders its own figures). Below
// it: an Overdue group (attention) then an Upcoming group, then a genuinely
// positive "You're all caught up" empty state when nothing is due.

// A decimal string carries a real (non-zero) value iff it contains a non-zero
// digit -- a pure string test that never coerces money to a JS number (Pitfall
// 1). The backend always emits both incoming/outgoing keys (defaulting to "0"),
// so a currency with cheques in only one direction has a "0" on the other side
// which we hide (UI-SPEC §2a: a figure appears only if it has a pending cheque).
function isNonZeroAmount(value: string): boolean {
  return /[1-9]/.test(value);
}

type MarkResult = {
  onRecorded: (sourceType: "cheque" | "occurrence") => void;
  onError: (message: "invalidTransition" | "recordError") => void;
};

// Resolves a cheque row (which carries only the cheque id) into the full Cheque
// from the cache and mounts the shared confirm dialog. Rendered only while a
// cheque mark action is active.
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

// Resolves an occurrence row into its full Occurrence + parent RecurringItem.
// WR-02: the /api/upcoming/ occurrence row carries `recurring_item` (the parent
// item id), so the item is matched by id -- two items sharing a name no longer
// collide into the first match (which left the second item's "Mark paid" a dead
// control, since occurrence ids are global and missed within the wrong item).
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

export function UpcomingDuePage() {
  const { t } = useTranslation(["dashboard", "cheques", "common"]);
  const { locale } = useLocale();
  const { data: settings } = useUserSettingsQuery();
  const calendarPref: CalendarPref =
    settings?.calendar_pref ?? (locale === "fa" ? "jalali" : "gregorian");
  const { calendar, locale: dateLocale } = useCalendarConfig(calendarPref);
  const navigate = useNavigate();
  // Gamification opt-out (D-05): the Dashboard widget + earn toast are shown ONLY when
  // the flag is ON. The earn toast is a client-side localStorage compare (D-06) -- it is
  // self-suppressing when opted out, but we also gate its Snackbar render here so the
  // landing surfaces a freshly-earned badge for opted-in users.
  const gamificationEnabled = settings?.gamification_enabled === true;
  const earnToast = useEarnToast();

  const { data, isLoading, isError, refetch } = useUpcomingQuery();

  // A single active mark target -- the row whose quick action opened the shared
  // confirm dialog. The launcher subcomponent resolves it to the full source.
  const [markTarget, setMarkTarget] = useState<UpcomingRow | null>(null);
  const [snackbar, setSnackbar] = useState<{ message: string; severity: "success" | "info" | "error" } | null>(
    null,
  );

  const now = new Date();

  const money = (value: string, currency: string) =>
    formatMoney(value, currency as CurrencyCode, locale);

  const absoluteDue = (iso: string): string =>
    apiToDateObject(iso, calendar, dateLocale).format("YYYY/MM/DD");

  const dueLine = (iso: string): string => {
    const relative = dueRelativeTime(iso, now, t, locale);
    const absolute = absoluteDue(iso);
    return relative ? `${relative} · ${absolute}` : absolute;
  };

  const kindBadgeLabel = (row: UpcomingRow): string => {
    if (row.type === "cheque") {
      return row.kind === "received"
        ? t("dashboard:kindChequeReceived")
        : t("dashboard:kindChequeIssued");
    }
    return row.kind === "installment" ? t("dashboard:kindInstallment") : t("dashboard:kindBill");
  };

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
    if (message === "invalidTransition") {
      setSnackbar({ message: t("cheques:invalidTransition"), severity: "info" });
      refetch();
    } else {
      setSnackbar({ message: t("cheques:confirm.error"), severity: "error" });
    }
  };

  const renderRow = (row: UpcomingRow, inOverdueGroup: boolean) => {
    const isCheque = row.type === "cheque";
    const isBounced = isCheque && row.status === "bounced";
    const TypeIcon = isCheque ? ReceiptLongIcon : EventRepeatIcon;

    // Quick action: bounced cheque -> View (its transitions live on /cheques);
    // pending cheque -> Mark cashed; unpaid/overdue occurrence -> Mark paid.
    const action = isBounced ? (
      <Button variant="outlined" size="small" onClick={() => navigate("/cheques")}>
        {t("dashboard:view")}
      </Button>
    ) : isCheque ? (
      <Button variant="outlined" size="small" onClick={() => setMarkTarget(row)}>
        {t("dashboard:markCashed")}
      </Button>
    ) : (
      <Button variant="outlined" size="small" onClick={() => setMarkTarget(row)}>
        {t("dashboard:markPaid")}
      </Button>
    );

    return (
      <ListItem key={`${row.type}-${row.id}`} disablePadding sx={{ mb: 1 }}>
        <Paper sx={{ width: "100%", p: 2, bgcolor: "grey.100" }}>
          <Box
            sx={{
              display: "flex",
              alignItems: "flex-start",
              justifyContent: "space-between",
              gap: 1,
              flexWrap: "wrap",
            }}
          >
            <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, minWidth: 0 }}>
              <TypeIcon fontSize="small" color="action" aria-hidden />
              <Chip variant="outlined" size="small" label={kindBadgeLabel(row)} />
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="body1" noWrap>
                  {primaryLine(row)}
                </Typography>
                <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, flexWrap: "wrap" }}>
                  <Typography variant="body2" color="text.secondary" noWrap>
                    {dueLine(row.due_date)}
                  </Typography>
                  {isBounced && (
                    <Chip
                      color="error"
                      variant="outlined"
                      size="small"
                      label={t("cheques:statusBounced")}
                    />
                  )}
                  {!isBounced && inOverdueGroup && (
                    <Chip
                      color="error"
                      variant="outlined"
                      size="small"
                      label={t("dashboard:overdueHeading")}
                    />
                  )}
                </Box>
              </Box>
            </Box>

            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1,
                flexShrink: 0,
                textAlign: "end",
              }}
            >
              {/* Neutral amount (D-03) -- never colored, never balance-styled. */}
              <Typography variant="body1">{money(row.amount, row.currency)}</Typography>
              {action}
            </Box>
          </Box>
        </Paper>
      </ListItem>
    );
  };

  // --- Expected strip (D-03) ------------------------------------------------
  const expected = data?.expected ?? {};
  const expectedEntries = Object.entries(expected).filter(
    ([, figures]) => isNonZeroAmount(figures.incoming) || isNonZeroAmount(figures.outgoing),
  );

  const expectedStrip = (
    <Paper sx={{ p: 3, bgcolor: "grey.100" }}>
      <Typography variant="h6">{t("dashboard:expectedHeading")}</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        {t("dashboard:expectedCaption")}
      </Typography>
      {expectedEntries.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          {t("dashboard:expectedNone")}
        </Typography>
      ) : (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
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
                    variant="body1"
                    color="text.primary"
                    component="span"
                    data-testid="expected-figure"
                  >
                    {money(figures.incoming, currency)}
                  </Typography>
                </Box>
              )}
              {isNonZeroAmount(figures.outgoing) && (
                <Box>
                  <Typography variant="body2" color="text.secondary" component="span">
                    {t("dashboard:outgoing")}
                  </Typography>{" "}
                  <Typography
                    variant="body1"
                    color="text.primary"
                    component="span"
                    data-testid="expected-figure"
                  >
                    {money(figures.outgoing, currency)}
                  </Typography>
                </Box>
              )}
            </Box>
          ))}
        </Box>
      )}
    </Paper>
  );

  // --- Upcoming & due list --------------------------------------------------
  const overdue = data?.overdue ?? [];
  const upcoming = data?.upcoming ?? [];

  const listContent = (() => {
    if (isLoading) {
      return (
        <Box sx={{ display: "flex", justifyContent: "center", mt: 6 }}>
          <CircularProgress aria-label={t("dashboard:pageHeading")} />
        </Box>
      );
    }
    if (isError) {
      return (
        <Box sx={{ mt: 4 }}>
          <Alert severity="error">{t("common:genericError")}</Alert>
        </Box>
      );
    }
    if (overdue.length === 0 && upcoming.length === 0) {
      // Genuinely positive "all caught up" empty state (distinct from a
      // first-run empty -- nothing is overdue or upcoming).
      return (
        <Box sx={{ textAlign: "center", mt: 6 }}>
          <CheckCircleOutlineIcon sx={{ fontSize: 48, color: "text.secondary" }} aria-hidden />
          <Typography variant="h6" sx={{ mt: 1 }}>
            {t("dashboard:emptyHeading")}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {t("dashboard:emptyBody")}
          </Typography>
        </Box>
      );
    }
    return (
      <>
        {overdue.length > 0 && (
          <Box sx={{ mt: 2 }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
              <ReportProblemOutlinedIcon fontSize="small" sx={{ color: "error.main" }} aria-hidden />
              <Typography variant="h6" sx={{ color: "error.main" }}>
                {t("dashboard:overdueHeading")}
              </Typography>
            </Box>
            <List>{overdue.map((row) => renderRow(row, true))}</List>
          </Box>
        )}
        {upcoming.length > 0 && (
          <Box sx={{ mt: 2 }}>
            <Typography variant="h6">{t("dashboard:upcomingHeading")}</Typography>
            <List>{upcoming.map((row) => renderRow(row, false))}</List>
          </Box>
        )}
      </>
    );
  })();

  return (
    <Container maxWidth="md" sx={{ py: 3 }}>
      <Typography variant="h4" sx={{ mb: 3 }}>
        {t("dashboard:pageHeading")}
      </Typography>

      {expectedStrip}

      {/* Compact achievements widget in the existing vertical flow, beneath the Expected
          strip -- rendered ONLY when the gamification opt-out is ON (D-04/D-05). */}
      {gamificationEnabled && <AchievementsWidget />}

      <Box sx={{ mt: 4 }}>{listContent}</Box>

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
        <Box sx={{ mt: 2 }}>
          <Alert severity={snackbar.severity} onClose={() => setSnackbar(null)}>
            {snackbar.message}
          </Alert>
        </Box>
      )}

      {/* Earn toast (D-06): a subtle in-app success Snackbar for a freshly-earned badge,
          driven by the client-side localStorage last-seen compare. Only meaningful when
          opted in; the hook itself is already suppressed when opted out. NO
          NotificationEvent, no email/Telegram, no server push. */}
      {gamificationEnabled && (
        <Snackbar
          open={earnToast.open}
          autoHideDuration={5000}
          onClose={earnToast.onClose}
        >
          <Alert severity="success" onClose={earnToast.onClose}>
            <AlertTitle>{earnToast.title}</AlertTitle>
            <bdi>{earnToast.body}</bdi>
          </Alert>
        </Snackbar>
      )}
    </Container>
  );
}
