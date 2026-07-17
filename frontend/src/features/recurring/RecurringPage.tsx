import { useState } from "react";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Container,
  Divider,
  FormControlLabel,
  IconButton,
  MenuItem,
  Select,
  Snackbar,
  Switch,
  Tooltip,
  Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import EditIcon from "@mui/icons-material/Edit";
import DeleteOutlinedIcon from "@mui/icons-material/DeleteOutlined";
import EventRepeatIcon from "@mui/icons-material/EventRepeat";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import { useTranslation } from "react-i18next";
import {
  useRecurringItemsQuery,
  useOccurrencesQuery,
  useCreateRecurringItem,
  useDeleteRecurringItem,
  type RecurringItem,
  type RecurringKind,
} from "../../lib/api/useRecurring";
import { useUserSettingsQuery } from "../../lib/api/useUserSettings";
import { formatMoney } from "../../lib/money/formatMoney";
import { apiToDateObject } from "../../lib/date/apiDate";
import { tehranToday } from "../../lib/date/tehranToday";
import { useCalendarConfig, type CalendarPref } from "../../lib/date/dateAdapter";
import { useLocale } from "../locale/LocaleProvider";
import { AddRecurringDialog } from "./AddRecurringDialog";
import { OccurrenceList, isOccurrenceOverdue } from "./OccurrenceList";

// Recurring management screen (UI-SPEC §4, RECUR-01/02). ONE unified list of
// items distinguished by a kind badge (Bill / Installment) -- mirroring the
// Phase-4 "one list, kind as a badge" pattern rather than tabs. Each item is
// an Accordion (first repo use, Novel Piece 6) whose details are the per-period
// occurrence rows. The Mark-paid quick action opens the shared confirm dialog
// (mounted inside OccurrenceList). Auto-completed installments (is_active=false)
// sit under a "Show completed" toggle; delete is reversible via Undo.

type KindFilter = RecurringKind | "all";
type NotifySeverity = "success" | "error" | "info";

type SnackbarState = {
  open: boolean;
  message: string;
  severity: NotifySeverity;
  // Present only for the reversible delete -- carries the item so Undo can
  // re-create it (a fresh id + re-materialized occurrences, matching the
  // ChequesPage delete-with-Undo precedent).
  deletedItem?: RecurringItem;
};

function useCalendarForSettings() {
  const { locale } = useLocale();
  const { data: settings } = useUserSettingsQuery();
  const calendarPref: CalendarPref =
    settings?.calendar_pref ?? (locale === "fa" ? "jalali" : "gregorian");
  const { calendar, locale: dateLocale } = useCalendarConfig(calendarPref);
  return { calendar, dateLocale, locale };
}

// A single recurring item as an Accordion. Owns its occurrence read (shared
// with the OccurrenceList in its details via the TanStack cache) so the summary
// can show installment progress + the "due now" status chip without expanding.
function RecurringAccordion({
  item,
  completed,
  onEdit,
  onDelete,
  onNotify,
}: {
  item: RecurringItem;
  completed: boolean;
  onEdit: (item: RecurringItem) => void;
  onDelete: (item: RecurringItem) => void;
  onNotify: (message: string, severity?: NotifySeverity) => void;
}) {
  const { t } = useTranslation(["recurring", "dashboard", "transactions", "common"]);
  const { calendar, dateLocale, locale } = useCalendarForSettings();
  const { data: occurrences = [] } = useOccurrencesQuery(item.id);

  // WR-03: Asia/Tehran day boundary (NOT UTC) -- shared helper keeps the
  // overdue chip in sync with OccurrenceList and the backend scan.
  const today = tehranToday();
  const nextDueText = apiToDateObject(item.next_due_date, calendar, dateLocale).format(
    "YYYY/MM/DD",
  );

  const isInstallment = item.kind === "installment";
  const paidCount = occurrences.filter((o) => o.status === "paid").length;

  // The current-period unpaid occurrence surfaces its status chip in the
  // summary so actionable items are visible without expanding (UI-SPEC §4a).
  const currentUnpaid = occurrences
    .filter((o) => o.status === "unpaid")
    .sort((a, b) => (a.due_date < b.due_date ? -1 : 1))[0];

  const scheduleParts = [t("recurring:scheduleMonthly", { date: nextDueText })];
  if (isInstallment && item.installment_count != null) {
    scheduleParts.push(
      t("recurring:installmentProgress", { paid: paidCount, count: item.installment_count }),
    );
    scheduleParts.push(formatMoney(item.amount, item.currency, locale));
  }

  const dueNowChip = (() => {
    if (!currentUnpaid) return null;
    if (isOccurrenceOverdue(currentUnpaid, today)) {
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
  })();

  return (
    <Accordion
      // Details mount only when expanded so occurrences load on demand.
      slotProps={{ transition: { unmountOnExit: true } }}
      sx={{ opacity: completed ? 0.6 : 1 }}
    >
      <AccordionSummary expandIcon={<ExpandMoreIcon />}>
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 1,
            width: "100%",
            flexWrap: "wrap",
          }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0 }}>
            <Chip
              icon={<EventRepeatIcon />}
              variant="outlined"
              size="small"
              label={isInstallment ? t("dashboard:kindInstallment") : t("dashboard:kindBill")}
            />
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="h6" noWrap>
                {item.name}
              </Typography>
              <Typography variant="body2" color="text.secondary" noWrap>
                {scheduleParts.join(" · ")}
              </Typography>
            </Box>
            {completed && (
              <Chip
                color="success"
                variant="outlined"
                size="small"
                label={t("recurring:completedChip")}
              />
            )}
            {dueNowChip}
          </Box>

          <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, flexShrink: 0 }}>
            <Tooltip title={t("transactions:editTooltip")}>
              <IconButton
                aria-label={t("transactions:editTooltip")}
                sx={{ width: 44, height: 44 }}
                onClick={(e) => {
                  e.stopPropagation();
                  onEdit(item);
                }}
              >
                <EditIcon />
              </IconButton>
            </Tooltip>
            <Tooltip title={t("transactions:deleteTooltip")}>
              <IconButton
                aria-label={t("transactions:deleteTooltip")}
                sx={{ width: 44, height: 44 }}
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(item);
                }}
              >
                <DeleteOutlinedIcon />
              </IconButton>
            </Tooltip>
          </Box>
        </Box>
      </AccordionSummary>
      <AccordionDetails>
        <OccurrenceList item={item} onNotify={onNotify} />
      </AccordionDetails>
    </Accordion>
  );
}

export function RecurringPage() {
  const { t } = useTranslation(["recurring", "dashboard", "common"]);

  const { data: items = [], isLoading, isError } = useRecurringItemsQuery();
  const createItem = useCreateRecurringItem();
  const deleteItem = useDeleteRecurringItem();

  const [kindFilter, setKindFilter] = useState<KindFilter>("all");
  const [showCompleted, setShowCompleted] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<RecurringItem | null>(null);
  const [snackbar, setSnackbar] = useState<SnackbarState>({
    open: false,
    message: "",
    severity: "success",
  });

  const notify = (message: string, severity: NotifySeverity = "success") =>
    setSnackbar({ open: true, message, severity });
  const closeSnackbar = () => setSnackbar((s) => ({ ...s, open: false }));

  const openCreateDialog = () => {
    setEditTarget(null);
    setDialogOpen(true);
  };
  const openEditDialog = (item: RecurringItem) => {
    setEditTarget(item);
    setDialogOpen(true);
  };
  const closeDialog = () => setDialogOpen(false);

  const handleDelete = async (item: RecurringItem) => {
    try {
      await deleteItem.mutateAsync(item.id);
      setSnackbar({
        open: true,
        message: t("recurring:deletedFeedback"),
        severity: "info",
        deletedItem: item,
      });
    } catch {
      notify(t("recurring:saveError"), "error");
    }
  };

  const handleUndoDelete = async () => {
    const item = snackbar.deletedItem;
    setSnackbar((s) => ({ ...s, open: false }));
    if (!item) return;
    try {
      await createItem.mutateAsync({
        kind: item.kind,
        name: item.name,
        amount: item.amount,
        currency: item.currency,
        linked_account: item.linked_account,
        category: item.category,
        start_date: item.start_date,
        installment_count: item.installment_count,
      });
    } catch {
      notify(t("recurring:saveError"), "error");
    }
  };

  const filtered = kindFilter === "all" ? items : items.filter((i) => i.kind === kindFilter);
  const activeItems = filtered.filter((i) => i.is_active);
  const completedItems = filtered.filter((i) => !i.is_active);

  const content = (() => {
    if (isLoading) {
      return (
        <Box sx={{ display: "flex", justifyContent: "center", mt: 6 }}>
          <CircularProgress aria-label={t("common:genericError")} />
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
    if (items.length === 0) {
      return (
        <Box sx={{ textAlign: "center", mt: 6 }}>
          <Typography variant="h5" gutterBottom>
            {t("recurring:emptyHeading")}
          </Typography>
          <Typography variant="body1" color="text.secondary" gutterBottom>
            {t("recurring:emptyBody")}
          </Typography>
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={openCreateDialog}
            sx={{ mt: 2 }}
          >
            {t("recurring:addRecurring")}
          </Button>
        </Box>
      );
    }
    return (
      <Box sx={{ mt: 2 }}>
        {activeItems.map((item) => (
          <RecurringAccordion
            key={item.id}
            item={item}
            completed={false}
            onEdit={openEditDialog}
            onDelete={handleDelete}
            onNotify={notify}
          />
        ))}

        {completedItems.length > 0 && (
          <>
            <FormControlLabel
              sx={{ mt: 2 }}
              control={
                <Switch
                  checked={showCompleted}
                  onChange={(e) => setShowCompleted(e.target.checked)}
                />
              }
              label={t("recurring:showCompleted")}
            />
            {showCompleted && (
              <>
                <Divider sx={{ my: 1 }} />
                {completedItems.map((item) => (
                  <RecurringAccordion
                    key={item.id}
                    item={item}
                    completed
                    onEdit={openEditDialog}
                    onDelete={handleDelete}
                    onNotify={notify}
                  />
                ))}
              </>
            )}
          </>
        )}
      </Box>
    );
  })();

  return (
    <Container maxWidth="md" sx={{ py: 3 }}>
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          mb: 2,
        }}
      >
        <Typography variant="h4">{t("recurring:pageHeading")}</Typography>
        <Button variant="contained" startIcon={<AddIcon />} onClick={openCreateDialog}>
          {t("recurring:addRecurring")}
        </Button>
      </Box>

      <Select
        size="small"
        value={kindFilter}
        onChange={(e) => setKindFilter(e.target.value as KindFilter)}
        aria-label={t("recurring:kindFilterAll")}
      >
        <MenuItem value="all">{t("recurring:kindFilterAll")}</MenuItem>
        <MenuItem value="bill">{t("recurring:kindToggleBill")}</MenuItem>
        <MenuItem value="installment">{t("recurring:kindToggleInstallment")}</MenuItem>
      </Select>

      {content}

      <AddRecurringDialog
        open={dialogOpen}
        onClose={closeDialog}
        editTarget={editTarget}
        onSaved={() => notify(t("recurring:savedFeedback"))}
        onError={() => notify(t("recurring:saveError"), "error")}
      />

      <Snackbar open={snackbar.open} autoHideDuration={5000} onClose={closeSnackbar}>
        <Alert
          severity={snackbar.severity}
          action={
            snackbar.deletedItem ? (
              <Button color="inherit" size="small" onClick={handleUndoDelete}>
                {t("recurring:undo")}
              </Button>
            ) : undefined
          }
        >
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Container>
  );
}
