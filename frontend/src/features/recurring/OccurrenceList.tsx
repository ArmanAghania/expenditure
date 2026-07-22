import { useState } from "react";
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  List,
  ListItem,
  Typography,
} from "@mui/material";
import { useTranslation } from "react-i18next";
import {
  useOccurrencesQuery,
  type Occurrence,
  type RecurringItem,
} from "../../lib/api/useRecurring";
import { useUserSettingsQuery } from "../../lib/api/useUserSettings";
import { formatMoney } from "../../lib/money/formatMoney";
import { apiToDateObject } from "../../lib/date/apiDate";
import { tehranToday } from "../../lib/date/tehranToday";
import { useCalendarConfig, type CalendarPref } from "../../lib/date/dateAdapter";
import { useLocale } from "../locale/LocaleProvider";
import { MarkCashedPaidDialog } from "../shared/MarkCashedPaidDialog";

type NotifySeverity = "success" | "error" | "info";

export type OccurrenceListProps = {
  item: RecurringItem;
  onNotify: (message: string, severity?: NotifySeverity) => void;
};

// Overdue is DERIVED AT READ (06-RESEARCH hybrid safety net, RECUR-02): an
// unpaid occurrence whose due date is already past renders the Overdue chip
// even if the backend materialize task hasn't flipped its status yet. ISO
// "YYYY-MM-DD" strings compare lexicographically, so no Date math is needed.
export function isOccurrenceOverdue(occ: Occurrence, today: string): boolean {
  return occ.status === "unpaid" && occ.due_date < today;
}

// The per-period occurrence rows inside an expanded recurring item (UI-SPEC
// §4b). Each row shows a status chip (Unpaid / Paid / Overdue), the due date in
// the user's calendar, the expected amount, and -- for unpaid/overdue rows --
// a "Mark paid" button that opens the shared confirm dialog with an
// {type:"occurrence"} source (never the transactions collection: the pay
// @action creates+links+transitions atomically, D-02).
export function OccurrenceList({ item, onNotify }: OccurrenceListProps) {
  const { t } = useTranslation(["recurring", "cheques", "dashboard", "common"]);
  const { locale } = useLocale();
  const { data: settings } = useUserSettingsQuery();
  const calendarPref: CalendarPref =
    settings?.calendar_pref ?? (locale === "fa" ? "jalali" : "gregorian");
  const { calendar, locale: dateLocale } = useCalendarConfig(calendarPref);

  // Shares the ["occurrences","list",item.id] cache with the summary's own
  // read -- TanStack dedupes, so mounting this on expand costs no extra fetch.
  const { data: occurrences = [], isLoading, refetch } = useOccurrencesQuery(item.id);
  const [payTarget, setPayTarget] = useState<Occurrence | null>(null);

  // WR-03: Asia/Tehran day boundary (NOT UTC) so read-derived overdue chips
  // agree with the backend materialize/reminder scan.
  const today = tehranToday();

  const dueDateText = (iso: string): string =>
    apiToDateObject(iso, calendar, dateLocale).format("YYYY/MM/DD");

  if (isLoading) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", py: 2 }}>
        <CircularProgress size={24} aria-label={t("common:genericError")} />
      </Box>
    );
  }

  if (occurrences.length === 0) {
    // No periods materialized yet (a just-created item until the daily task).
    return (
      <Typography variant="body2" color="text.secondary" sx={{ py: 1 }}>
        {t("recurring:occurrenceEmpty", { date: dueDateText(item.next_due_date) })}
      </Typography>
    );
  }

  // Newest period first (period is "YYYY-MM", lexicographic sort works).
  const sorted = [...occurrences].sort((a, b) => (a.period < b.period ? 1 : -1));

  const statusChip = (occ: Occurrence) => {
    if (occ.status === "paid") {
      return (
        <Chip
          color="success"
          variant="outlined"
          size="small"
          label={t("recurring:occurrencePaid")}
        />
      );
    }
    if (isOccurrenceOverdue(occ, today)) {
      return (
        <Chip
          color="error"
          variant="outlined"
          size="small"
          label={t("recurring:occurrenceOverdue")}
        />
      );
    }
    return <Chip variant="outlined" size="small" label={t("recurring:occurrenceUnpaid")} />;
  };

  return (
    <>
      <List disablePadding>
        {sorted.map((occ) => {
          const actionable = occ.status !== "paid"; // unpaid or overdue
          return (
            <ListItem key={occ.id} disablePadding sx={{ mb: 1 }}>
              <Box
                sx={{
                  width: "100%",
                  p: 1.5,
                  bgcolor: "background.paper",
                  border: "1px solid",
                  borderColor: "leaf.main",
                  borderRadius: 1,
                }}
              >
                <Box
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 1,
                    flexWrap: "wrap",
                  }}
                >
                  <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0 }}>
                    {statusChip(occ)}
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="body1" noWrap>
                        {dueDateText(occ.due_date)}
                      </Typography>
                      <Typography variant="body2" color="text.secondary" noWrap>
                        {formatMoney(occ.expected_amount, item.currency, locale)}
                      </Typography>
                    </Box>
                  </Box>
                  {actionable && (
                    <Button variant="outlined" size="small" onClick={() => setPayTarget(occ)}>
                      {t("dashboard:markPaid")}
                    </Button>
                  )}
                </Box>
              </Box>
            </ListItem>
          );
        })}
      </List>

      {payTarget && (
        <MarkCashedPaidDialog
          open={payTarget !== null}
          onClose={() => setPayTarget(null)}
          source={{ type: "occurrence", occurrence: payTarget, item }}
          onRecorded={() => {
            setPayTarget(null);
            onNotify(t("cheques:confirm.paymentFeedback"), "success");
          }}
          onError={(message) => {
            setPayTarget(null);
            if (message === "invalidTransition") {
              // The occurrence was paid elsewhere -- refetch so the row's chip
              // self-corrects. Reuses the shared confirm-dialog's refresh copy
              // (06-06 nests the dialog's messaging under cheques:*).
              onNotify(t("cheques:invalidTransition"), "info");
              refetch();
            } else {
              onNotify(t("cheques:confirm.error"), "error");
            }
          }}
        />
      )}
    </>
  );
}
