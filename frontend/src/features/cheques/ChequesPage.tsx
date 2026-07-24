import { useRef, useState } from "react";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Container,
  IconButton,
  MenuItem,
  Select,
  Snackbar,
  Tab,
  Tabs,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import EditIcon from "@mui/icons-material/Edit";
import DeleteOutlinedIcon from "@mui/icons-material/DeleteOutlined";
import { useTranslation } from "react-i18next";
import {
  useChequesQuery,
  useDeleteCheque,
  useCreateCheque,
  type Cheque,
  type ChequeDirection,
  type ChequeStatus,
} from "../../lib/api/useCheques";
import { useUserSettingsQuery } from "../../lib/api/useUserSettings";
import { formatMoney } from "../../lib/money/formatMoney";
import { apiToDateObject } from "../../lib/date/apiDate";
import { useCalendarConfig, type CalendarPref } from "../../lib/date/dateAdapter";
import { tehranToday } from "../../lib/date/tehranToday";
import { Masthead, Stamp, type StampTone } from "../../components/almanac";
import { useGSAP, stagger } from "../../motion";
import { useLocale } from "../locale/LocaleProvider";
import { AddChequeDialog } from "./AddChequeDialog";
import { ChequeTransitionDialog, type ChequeTransitionKind } from "./ChequeTransitionDialogs";
import { MarkCashedPaidDialog } from "../shared/MarkCashedPaidDialog";
import { AttachmentIndicator } from "../shared/AttachmentIndicator";

// Cheques management screen (UISC-03, D-01/D-02) -- re-skinned into the almanac
// language: a compact Masthead + a screen-local DENSE ledger table
// (direction · counterparty · amount · due · status) reusing PredictedVsActualCard's
// grammar (microLabel column heads, `.figure` mono cells, `leaf` hairline rules).
//
// Status is the `Stamp` primitive (D-02's RESERVED home -- Cheques is the ONLY
// screen that uses it): cashed→paid (grow), bounced→bounced (garnet),
// pending-past-due→overdue (garnet), pending→neutral, cancelled→neutral. Overdue is
// DERIVED CLIENT-SIDE against the Asia/Tehran day boundary (Pitfall 8) -- it is not a
// server status field; a pending cheque whose `due_date` has passed reads as overdue.
//
// The v1.0 behavior is preserved verbatim: the Tabs split of Issued/Received, the
// in-tab status filter, the three pending-only transition buttons (Cash opens the
// shared MarkCashedPaidDialog, Bounce/Cancel the neutral confirms), the garnet
// `bouncedFollowUp` line, the pending-only reversible delete + Undo (WR-04 -- a neutral
// trash + Snackbar, never a hard garnet confirm), the 409-refetch path, and the two
// distinct empty states.
// No count-up (Cheques is a pure table, D-05).

type StatusFilter = ChequeStatus | "all";

type SnackbarState = {
  open: boolean;
  message: string;
  severity: "success" | "error" | "info";
  // Present only for the reversible delete -- carries the original values so
  // Undo can re-create the cheque exactly (deletion is genuinely re-creatable,
  // unlike a terminal FSM transition).
  deletedCheque?: Cheque;
};

const STATUS_FILTERS: StatusFilter[] = ["all", "pending", "cashed", "bounced", "cancelled"];

// Figure-column geometry so the microLabel header and the body cells align
// (logical-end amount; fixed direction/due/status columns; counterparty flexes).
const DIR_COL = { width: 96, flexShrink: 0 } as const;
const AMOUNT_COL = { width: 136, flexShrink: 0, textAlign: "end" as const };
const DUE_COL = { width: 112, flexShrink: 0 } as const;
const STATUS_COL = { width: 120, flexShrink: 0 } as const;

// Cheque status -> Stamp tone (D-02). Overdue is DERIVED client-side, mirroring the
// backend's Asia/Tehran day boundary (Pitfall 8) -- a pending cheque whose due_date
// has passed reads as overdue; it is never trusted from the wire.
function stampTone(cheque: Cheque): StampTone {
  switch (cheque.status) {
    case "cashed":
      return "paid";
    case "bounced":
      return "bounced";
    case "cancelled":
      return "neutral";
    default:
      // pending: garnet overdue once the Tehran-day due date has passed, else neutral.
      return cheque.due_date < tehranToday() ? "overdue" : "neutral";
  }
}

export function ChequesPage() {
  const { t } = useTranslation(["cheques", "dashboard", "transactions", "accounts", "common"]);
  const { locale } = useLocale();
  const theme = useTheme();
  // Below md the dense ledger REFLOWS into stacked blocks so the 3 transition buttons
  // + edit/delete never scroll off-screen.
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));
  const { data: settings } = useUserSettingsQuery();
  const calendarPref: CalendarPref =
    settings?.calendar_pref ?? (locale === "fa" ? "jalali" : "gregorian");
  const { calendar, locale: dateLocale } = useCalendarConfig(calendarPref);

  const [tab, setTab] = useState<ChequeDirection>("issued");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const {
    data: cheques = [],
    isLoading,
    isError,
    refetch,
  } = useChequesQuery({ direction: tab });
  const deleteCheque = useDeleteCheque();
  const createCheque = useCreateCheque();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Cheque | null>(null);
  const [cashTarget, setCashTarget] = useState<Cheque | null>(null);
  const [transition, setTransition] = useState<{
    kind: ChequeTransitionKind;
    cheque: Cheque;
  } | null>(null);
  const [snackbar, setSnackbar] = useState<SnackbarState>({
    open: false,
    message: "",
    severity: "success",
  });

  // Query is scoped by direction (the tab); the status filter is applied
  // client-side so we can distinguish "no cheques in this direction at all"
  // from "filtered everything out" -- two DISTINCT empty states (UI-SPEC §3d).
  const filtered =
    statusFilter === "all" ? cheques : cheques.filter((c) => c.status === statusFilter);

  // One orchestrated load sequence: the Masthead self-sweeps its gold rule; the ledger
  // rows stagger in. The stagger helper self-guards reduced-motion (snaps every row to
  // its final visible state), so the same rows show statically under reduce.
  const scope = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      stagger(".ledger-row");
    },
    { scope, dependencies: [filtered] },
  );

  const notify = (message: string, severity: SnackbarState["severity"] = "success") =>
    setSnackbar({ open: true, message, severity });

  const closeSnackbar = () => setSnackbar((s) => ({ ...s, open: false }));

  const openCreateDialog = () => {
    setEditTarget(null);
    setDialogOpen(true);
  };
  const openEditDialog = (cheque: Cheque) => {
    setEditTarget(cheque);
    setDialogOpen(true);
  };
  const closeDialog = () => setDialogOpen(false);

  const handleDelete = async (cheque: Cheque) => {
    try {
      await deleteCheque.mutateAsync(cheque.id);
      setSnackbar({
        open: true,
        message: t("cheques:deletedFeedback"),
        severity: "info",
        deletedCheque: cheque,
      });
    } catch {
      notify(t("cheques:deleteError"), "error");
    }
  };

  const handleUndoDelete = async () => {
    const cheque = snackbar.deletedCheque;
    setSnackbar((s) => ({ ...s, open: false }));
    if (!cheque) return;
    try {
      await createCheque.mutateAsync({
        direction: cheque.direction,
        counterparty: cheque.counterparty,
        amount: cheque.amount,
        currency: cheque.currency,
        due_date: cheque.due_date,
        linked_account: cheque.linked_account,
        cheque_number: cheque.cheque_number,
        bank_name: cheque.bank_name,
        note: cheque.note,
      });
    } catch {
      notify(t("cheques:deleteError"), "error");
    }
  };

  const counterpartyText = (cheque: Cheque): string =>
    cheque.direction === "received"
      ? t("dashboard:fromPayer", { payer: cheque.counterparty })
      : t("dashboard:toPayee", { payee: cheque.counterparty });

  const dueDateText = (cheque: Cheque): string =>
    apiToDateObject(cheque.due_date, calendar, dateLocale).format("YYYY/MM/DD");

  // cheque_number / bank_name are neither their own column nor money -- they ride a
  // small muted meta line under the counterparty so no v1.0 detail is dropped.
  const metaLine = (cheque: Cheque): string =>
    [cheque.cheque_number, cheque.bank_name].filter(Boolean).join(" · ");

  const statusLabel = (cheque: Cheque): string =>
    t(
      `cheques:status${cheque.status.charAt(0).toUpperCase()}${cheque.status.slice(1)}` as
        | "cheques:statusPending"
        | "cheques:statusCashed"
        | "cheques:statusBounced"
        | "cheques:statusCancelled",
    );

  const renderRow = (cheque: Cheque) => {
    const isPending = cheque.status === "pending";
    const isBounced = cheque.status === "bounced";
    const meta = metaLine(cheque);
    const actionsNode = (
      <>
        {isPending && (
          <>
            <Button variant="outlined" size="small" onClick={() => setCashTarget(cheque)}>
              {t("cheques:transitionCash")}
            </Button>
            <Button color="inherit" size="small" onClick={() => setTransition({ kind: "bounce", cheque })}>
              {t("cheques:transitionBounce")}
            </Button>
            <Button color="inherit" size="small" onClick={() => setTransition({ kind: "cancel", cheque })}>
              {t("cheques:transitionCancel")}
            </Button>
          </>
        )}
        <AttachmentIndicator
          target={{ type: "cheque", id: cheque.id }}
          summary={cheque.attachments ?? []}
          subtitle={counterpartyText(cheque)}
        />
        <Tooltip title={t("transactions:editTooltip")}>
          <IconButton
            aria-label={t("transactions:editTooltip")}
            sx={{ width: 44, height: 44 }}
            onClick={() => openEditDialog(cheque)}
          >
            <EditIcon />
          </IconButton>
        </Tooltip>
        {isPending && (
          <Tooltip title={t("transactions:deleteTooltip")}>
            <IconButton
              aria-label={t("transactions:deleteTooltip")}
              sx={{ width: 44, height: 44 }}
              onClick={() => handleDelete(cheque)}
            >
              <DeleteOutlinedIcon />
            </IconButton>
          </Tooltip>
        )}
      </>
    );

    // Mobile (<md): stacked block — counterparty + amount on line 1, direction/due/status
    // on line 2, then all actions wrap on their own line. No cell or button off-screen.
    if (isMobile) {
      return (
        <Box
          key={cheque.id}
          className="ledger-row"
          sx={{ py: 1.5, borderBottom: `1px solid ${theme.palette.leaf.main}`, display: "flex", flexDirection: "column", gap: 0.5 }}
        >
          <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 1 }}>
            <Typography variant="body1" component="div" noWrap sx={{ minWidth: 0, textAlign: "start", color: theme.palette.text.primary }}>
              {counterpartyText(cheque)}
            </Typography>
            <Typography className="figure" component="div" sx={{ flexShrink: 0, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums", color: theme.palette.text.primary }}>
              <bdi>{formatMoney(cheque.amount, cheque.currency, locale)}</bdi>
            </Typography>
          </Box>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
            <Typography variant="body2" component="div" sx={{ color: theme.palette.text.secondary }}>
              {t(cheque.direction === "issued" ? "cheques:directionIssued" : "cheques:directionReceived")}
            </Typography>
            <Typography variant="body2" component="div" sx={{ color: theme.palette.text.secondary }}>
              <bdi>{dueDateText(cheque)}</bdi>
            </Typography>
            <Stamp label={statusLabel(cheque)} tone={stampTone(cheque)} />
          </Box>
          {meta && (
            <Typography variant="body2" component="div" noWrap sx={{ color: theme.palette.text.secondary }}>
              {meta}
            </Typography>
          )}
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, flexWrap: "wrap" }}>{actionsNode}</Box>
          {isBounced && (
            <Typography variant="body2" color="error.main">
              {t("cheques:bouncedFollowUp")}
            </Typography>
          )}
        </Box>
      );
    }
    return (
      <Box
        key={cheque.id}
        className="ledger-row"
        sx={{
          py: 1,
          borderBottom: `1px solid ${theme.palette.leaf.main}`,
        }}
      >
        {/* Row stays a single non-wrapping line so its columns align with the header;
            the whole ledger scrolls horizontally within its card on a narrow viewport. */}
        <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
          <Typography
            variant="body2"
            component="div"
            sx={{ ...DIR_COL, color: theme.palette.text.secondary }}
          >
            {t(
              cheque.direction === "issued"
                ? "cheques:directionIssued"
                : "cheques:directionReceived",
            )}
          </Typography>

          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography
              variant="body1"
              component="div"
              noWrap
              sx={{ textAlign: "start", color: theme.palette.text.primary }}
            >
              {counterpartyText(cheque)}
            </Typography>
            {meta && (
              <Typography
                variant="body2"
                component="div"
                noWrap
                sx={{ color: theme.palette.text.secondary }}
              >
                {meta}
              </Typography>
            )}
          </Box>

          <Typography
            className="figure"
            component="div"
            sx={{
              ...AMOUNT_COL,
              fontVariantNumeric: "tabular-nums",
              color: theme.palette.text.primary,
            }}
          >
            <bdi>{formatMoney(cheque.amount, cheque.currency, locale)}</bdi>
          </Typography>

          <Typography
            variant="body2"
            component="div"
            sx={{ ...DUE_COL, color: theme.palette.text.secondary }}
          >
            <bdi>{dueDateText(cheque)}</bdi>
          </Typography>

          <Box sx={STATUS_COL}>
            <Stamp label={statusLabel(cheque)} tone={stampTone(cheque)} />
          </Box>

          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 0.5,
              flexShrink: 0,
              flexWrap: "wrap",
            }}
          >
            {actionsNode}
          </Box>
        </Box>

        {isBounced && (
          <Typography variant="body2" color="error.main" sx={{ mt: 1 }}>
            {t("cheques:bouncedFollowUp")}
          </Typography>
        )}
      </Box>
    );
  };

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
    if (cheques.length === 0) {
      // No cheques in this direction at all.
      return (
        <Box sx={{ textAlign: "center", mt: 6 }}>
          <Typography variant="body1">
            {tab === "issued" ? t("cheques:emptyIssued") : t("cheques:emptyReceived")}
          </Typography>
        </Box>
      );
    }
    if (filtered.length === 0) {
      // The status filter excluded everything -- distinct copy + a reset.
      return (
        <Box sx={{ textAlign: "center", mt: 6 }}>
          <Typography variant="body1" gutterBottom>
            {t("cheques:emptyFiltered")}
          </Typography>
          <Button variant="text" onClick={() => setStatusFilter("all")} sx={{ mt: 1 }}>
            {t("cheques:clearFilter")}
          </Button>
        </Box>
      );
    }
    return (
      <Box ref={scope} sx={{ mt: 2 }}>
        {/* microLabel header row -- hidden on mobile, where rows stack into blocks. */}
        <Box
          sx={{
            display: { xs: "none", md: "flex" },
            alignItems: "center",
            gap: 2,
            pb: 0.5,
            borderBottom: `1px solid ${theme.palette.leaf.main}`,
          }}
        >
          <Typography
            variant="microLabel"
            component="div"
            sx={{ ...DIR_COL, color: theme.palette.text.secondary }}
          >
            {t("cheques:col.direction")}
          </Typography>
          <Typography
            variant="microLabel"
            component="div"
            sx={{ flex: 1, minWidth: 0, color: theme.palette.text.secondary }}
          >
            {t("cheques:col.counterparty")}
          </Typography>
          <Typography
            variant="microLabel"
            component="div"
            sx={{ ...AMOUNT_COL, color: theme.palette.text.secondary }}
          >
            {t("cheques:col.amount")}
          </Typography>
          <Typography
            variant="microLabel"
            component="div"
            sx={{ ...DUE_COL, color: theme.palette.text.secondary }}
          >
            {t("cheques:col.due")}
          </Typography>
          <Typography
            variant="microLabel"
            component="div"
            sx={{ ...STATUS_COL, color: theme.palette.text.secondary }}
          >
            {t("cheques:col.status")}
          </Typography>
        </Box>

        {filtered.map(renderRow)}
      </Box>
    );
  })();

  return (
    <Container maxWidth="md" sx={{ py: 3 }}>
      <Masthead
        title={t("cheques:pageHeading")}
        action={
          <Button variant="contained" startIcon={<AddIcon />} onClick={openCreateDialog}>
            {t("cheques:addCheque")}
          </Button>
        }
      />

      <Tabs
        value={tab}
        onChange={(_, next: ChequeDirection) => setTab(next)}
        sx={{ mt: 2, borderBottom: 1, borderColor: "divider" }}
      >
        <Tab value="issued" label={t("cheques:tabIssued")} />
        <Tab value="received" label={t("cheques:tabReceived")} />
      </Tabs>

      <Box sx={{ mt: 2 }}>
        <Select
          size="small"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
          aria-label={t("cheques:statusFilterAll")}
        >
          {STATUS_FILTERS.map((value) => (
            <MenuItem key={value} value={value}>
              {value === "all"
                ? t("cheques:statusFilterAll")
                : t(
                    `cheques:status${value.charAt(0).toUpperCase()}${value.slice(1)}` as
                      | "cheques:statusPending"
                      | "cheques:statusCashed"
                      | "cheques:statusBounced"
                      | "cheques:statusCancelled",
                  )}
            </MenuItem>
          ))}
        </Select>
      </Box>

      {content}

      <AddChequeDialog
        open={dialogOpen}
        onClose={closeDialog}
        editTarget={editTarget}
        onSaved={() => notify(t("cheques:savedFeedback"))}
        onError={() => notify(t("cheques:saveError"), "error")}
      />

      {cashTarget && (
        <MarkCashedPaidDialog
          open={cashTarget !== null}
          onClose={() => setCashTarget(null)}
          source={{ type: "cheque", cheque: cashTarget }}
          onRecorded={() => {
            setCashTarget(null);
            notify(t("cheques:confirm.cashedFeedback"));
          }}
          onError={(message) => {
            setCashTarget(null);
            if (message === "invalidTransition") {
              notify(t("cheques:invalidTransition"), "info");
              refetch();
            } else {
              notify(t("cheques:confirm.error"), "error");
            }
          }}
        />
      )}

      {transition && (
        <ChequeTransitionDialog
          open={transition !== null}
          kind={transition.kind}
          cheque={transition.cheque}
          onClose={() => setTransition(null)}
          onDone={(kind) => {
            setTransition(null);
            notify(
              kind === "bounce"
                ? t("cheques:bouncedFeedback")
                : t("cheques:cancelledFeedback"),
            );
          }}
          onInvalidTransition={() => {
            setTransition(null);
            notify(t("cheques:invalidTransition"), "info");
            refetch();
          }}
          onError={() => {
            setTransition(null);
            notify(t("common:genericError"), "error");
          }}
        />
      )}

      <Snackbar open={snackbar.open} autoHideDuration={5000} onClose={closeSnackbar}>
        <Alert
          severity={snackbar.severity}
          action={
            snackbar.deletedCheque ? (
              <Button color="inherit" size="small" onClick={handleUndoDelete}>
                {t("cheques:undo")}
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
