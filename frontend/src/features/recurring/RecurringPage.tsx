import { useRef, useState } from "react";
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
  useTheme,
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
import { Masthead } from "../../components/almanac/Masthead";
import { DestructiveConfirmDialog } from "../../components/almanac/DestructiveConfirmDialog";
import { useGSAP, stagger } from "../../motion";
import { AddRecurringDialog } from "./AddRecurringDialog";
import { OccurrenceList, isOccurrenceOverdue } from "./OccurrenceList";

// Recurring management screen (UI-SPEC §4, RECUR-01/02), re-skinned into the
// almanac language (UISC-03, D-01). ONE unified list of items distinguished by a
// kind badge (Bill / Installment) is re-typeset as a DENSE accordion-in-table:
// each item is a summary ledger row (item · cadence · next · amount) whose
// AccordionDetails (the per-period occurrence rows) mount on demand (Q4 -- keep
// the accordion, restyle only). Status uses LIGHTER markers (kind Chip, completed
// grow chip, overdue garnet chip) -- lighter markers only, per D-02 (the strong
// status motif is reserved for the cheque lifecycle, never used here).
// Installment progress {paid}/{count} is a COUNT (never money). The Mark-paid
// quick action opens the shared confirm dialog (mounted inside OccurrenceList).
// Auto-completed installments (is_active=false) sit under a "Show completed"
// toggle. No count-up on this screen (D-05: Recurring stays a pure table).

type KindFilter = RecurringKind | "all";
type NotifySeverity = "success" | "error" | "info";

type SnackbarState = {
  open: boolean;
  message: string;
  severity: NotifySeverity;
};

// Dense-table column geometry so the microLabel header, the summary rows, and
// the actions align on shared logical-end figure cells.
const CADENCE_COL = { width: 104, flexShrink: 0 } as const;
const NEXT_COL = { width: 108, flexShrink: 0 } as const;
const AMOUNT_COL = { width: 132, flexShrink: 0, textAlign: "end" as const } as const;
// Reserves the row-end space the accordion spends on the actions + expand glyph
// so the header cells line up over the summary cells.
const ACTIONS_COL = { width: 148, flexShrink: 0 } as const;

function useCalendarForSettings() {
  const { locale } = useLocale();
  const { data: settings } = useUserSettingsQuery();
  const calendarPref: CalendarPref =
    settings?.calendar_pref ?? (locale === "fa" ? "jalali" : "gregorian");
  const { calendar, locale: dateLocale } = useCalendarConfig(calendarPref);
  return { calendar, dateLocale, locale };
}

// A single recurring item as a dense accordion-in-table row. Owns its occurrence
// read (shared with the OccurrenceList in its details via the TanStack cache) so
// the summary can show installment progress + the "due now" status chip without
// expanding.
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
  const theme = useTheme();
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

  // LIGHTER marker (D-02, lighter markers only): the current-unpaid occurrence
  // surfaces a neutral due-now chip, or a garnet (error) chip once it is overdue.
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
      className="ledger-row"
      // Details mount only when expanded so occurrences load on demand.
      slotProps={{ transition: { unmountOnExit: true } }}
      sx={{ opacity: completed ? 0.6 : 1 }}
    >
      <AccordionSummary expandIcon={<ExpandMoreIcon />}>
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            // On a phone (<sm) the amount + action cluster wraps below the item instead
            // of pushing a button off-screen; at sm+ (where the cadence/next columns
            // appear) it stays one line.
            flexWrap: { xs: "wrap", sm: "nowrap" },
            gap: 2,
            width: "100%",
            minWidth: 0,
          }}
        >
          {/* item cell -- kind badge + name + LIGHTER status chips. */}
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, flex: 1, minWidth: { xs: "100%", sm: 0 } }}>
            <Chip
              icon={<EventRepeatIcon />}
              variant="outlined"
              size="small"
              label={isInstallment ? t("dashboard:kindInstallment") : t("dashboard:kindBill")}
            />
            <Typography variant="body1" component="h3" noWrap sx={{ minWidth: 0 }}>
              {item.name}
            </Typography>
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

          {/* cadence cell -- "Monthly"; installments add the {paid}/{count} COUNT
              (RULE A: a count, NEVER formatMoney). */}
          <Box sx={{ ...CADENCE_COL, display: { xs: "none", sm: "block" } }}>
            <Typography variant="body2" color="text.secondary" noWrap>
              {t("recurring:cadenceMonthly")}
            </Typography>
            {isInstallment && item.installment_count != null && (
              <Typography variant="microLabel" component="div" color="text.secondary" noWrap>
                {t("recurring:installmentProgress", {
                  paid: paidCount,
                  count: item.installment_count,
                })}
              </Typography>
            )}
          </Box>

          {/* next cell -- next due date in the user's calendar. */}
          <Typography
            variant="body2"
            color="text.secondary"
            noWrap
            sx={{ ...NEXT_COL, display: { xs: "none", sm: "block" } }}
          >
            {nextDueText}
          </Typography>

          {/* amount cell -- money (RULE A: formatMoney, mono .figure, <bdi>). */}
          <Typography
            className="figure"
            component="div"
            sx={{
              ...AMOUNT_COL,
              fontVariantNumeric: "tabular-nums",
              color: theme.palette.text.primary,
            }}
          >
            <bdi>{formatMoney(item.amount, item.currency, locale)}</bdi>
          </Typography>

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
  const theme = useTheme();

  const { data: items = [], isLoading, isError } = useRecurringItemsQuery();
  const deleteItem = useDeleteRecurringItem();

  const [kindFilter, setKindFilter] = useState<KindFilter>("all");
  const [showCompleted, setShowCompleted] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<RecurringItem | null>(null);
  // The item pending hard-confirm deletion (D-03): delete now routes through the
  // garnet DestructiveConfirmDialog. The v1.0 reversible-delete + Undo snackbar is
  // REMOVED (the one Phase-17 behavior change, Open Q2 confirmed) -- there is no
  // re-create path after confirm.
  const [deleteTarget, setDeleteTarget] = useState<RecurringItem | null>(null);
  const [snackbar, setSnackbar] = useState<SnackbarState>({
    open: false,
    message: "",
    severity: "success",
  });

  // Reveal the ledger rows in order (short fade+rise); the stagger guard snaps
  // every row to its final visible state under reduced motion (parity with
  // LedgerTable). No count-up on this screen (D-05).
  const scope = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      stagger(".ledger-row");
    },
    { scope, dependencies: [items, showCompleted, kindFilter] },
  );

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

  // Hard delete (D-03, Open Q2): confirming the garnet dialog removes the item
  // permanently -- no Undo, no re-create path. The confirm button is gated by the
  // mutation's in-flight state (busy). On success the dialog closes; on failure
  // the dialog stays open so the user can retry or cancel.
  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteItem.mutateAsync(deleteTarget.id);
      setDeleteTarget(null);
    } catch {
      notify(t("recurring:saveError"), "error");
    }
  };

  const filtered = kindFilter === "all" ? items : items.filter((i) => i.kind === kindFilter);
  const activeItems = filtered.filter((i) => i.is_active);
  const completedItems = filtered.filter((i) => !i.is_active);

  // The dense-table microLabel header (item · cadence · next · amount). Rendered
  // once above the accordion rows; the trailing spacer reserves the row-end
  // actions/expand space so the header cells sit over the summary cells.
  const tableHeader = (
    <Box
      sx={{
        // Hidden on phones (<sm), where each accordion summary reflows (item on its own
        // line, amount + actions wrapping below); the column header is meaningless stacked.
        display: { xs: "none", sm: "flex" },
        alignItems: "center",
        gap: 2,
        px: 2,
        pb: 0.5,
        borderBottom: `1px solid ${theme.palette.leaf.main}`,
      }}
    >
      <Typography
        variant="microLabel"
        component="div"
        sx={{ flex: 1, minWidth: 0, color: theme.palette.text.secondary }}
      >
        {t("recurring:col.item")}
      </Typography>
      <Typography
        variant="microLabel"
        component="div"
        sx={{ ...CADENCE_COL, display: { xs: "none", sm: "block" }, color: theme.palette.text.secondary }}
      >
        {t("recurring:col.cadence")}
      </Typography>
      <Typography
        variant="microLabel"
        component="div"
        sx={{ ...NEXT_COL, display: { xs: "none", sm: "block" }, color: theme.palette.text.secondary }}
      >
        {t("recurring:col.next")}
      </Typography>
      <Typography
        variant="microLabel"
        component="div"
        sx={{ ...AMOUNT_COL, color: theme.palette.text.secondary }}
      >
        {t("recurring:col.amount")}
      </Typography>
      <Box sx={ACTIONS_COL} />
    </Box>
  );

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
        {tableHeader}
        {activeItems.map((item) => (
          <RecurringAccordion
            key={item.id}
            item={item}
            completed={false}
            onEdit={openEditDialog}
            onDelete={setDeleteTarget}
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
                    onDelete={setDeleteTarget}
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
      <Masthead
        title={t("recurring:pageHeading")}
        action={
          <Button variant="contained" startIcon={<AddIcon />} onClick={openCreateDialog}>
            {t("recurring:addRecurring")}
          </Button>
        }
      />

      <Select
        size="small"
        value={kindFilter}
        onChange={(e) => setKindFilter(e.target.value as KindFilter)}
        aria-label={t("recurring:kindFilterAll")}
        sx={{ mt: 2 }}
      >
        <MenuItem value="all">{t("recurring:kindFilterAll")}</MenuItem>
        <MenuItem value="bill">{t("recurring:kindToggleBill")}</MenuItem>
        <MenuItem value="installment">{t("recurring:kindToggleInstallment")}</MenuItem>
      </Select>

      <Box ref={scope}>{content}</Box>

      <AddRecurringDialog
        open={dialogOpen}
        onClose={closeDialog}
        editTarget={editTarget}
        onSaved={() => notify(t("recurring:savedFeedback"))}
        onError={() => notify(t("recurring:saveError"), "error")}
      />

      {/* Hard-confirm delete (D-03, Open Q2) -- garnet, explicit confirm, no Undo. */}
      <DestructiveConfirmDialog
        open={deleteTarget !== null}
        title={t("recurring:delete.title", { item: deleteTarget?.name })}
        body={t("recurring:delete.body")}
        confirmLabel={t("recurring:delete.confirm")}
        cancelLabel={t("common:cancel")}
        busy={deleteItem.isPending}
        onConfirm={handleConfirmDelete}
        onClose={() => setDeleteTarget(null)}
      />

      <Snackbar open={snackbar.open} autoHideDuration={5000} onClose={closeSnackbar}>
        <Alert severity={snackbar.severity}>{snackbar.message}</Alert>
      </Snackbar>
    </Container>
  );
}
