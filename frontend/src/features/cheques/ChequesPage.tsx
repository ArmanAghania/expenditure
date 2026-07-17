import { useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Container,
  IconButton,
  List,
  ListItem,
  MenuItem,
  Paper,
  Select,
  Snackbar,
  Tab,
  Tabs,
  Tooltip,
  Typography,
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
import { useLocale } from "../locale/LocaleProvider";
import { AddChequeDialog } from "./AddChequeDialog";
import { ChequeTransitionDialog, type ChequeTransitionKind } from "./ChequeTransitionDialogs";
import { MarkCashedPaidDialog } from "../shared/MarkCashedPaidDialog";
import { AttachmentIndicator } from "../shared/AttachmentIndicator";

// Cheques management screen (UI-SPEC §3). A Tabs split of Issued/Received --
// content-heavy rows (counterparty + amount + due date + status chip + up to
// three transition buttons) preclude twin columns -- with an in-tab status
// filter, color-coded 4-state chips, the add/edit dialog, the neutral-button
// bounce/cancel confirms, delete-with-Undo, and the "Cash" quick action that
// opens the shared MarkCashedPaidDialog (source={type:"cheque"}). Transitions
// are pending-only (the FSM is terminal); a 409 shows the refetch copy.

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

export function ChequesPage() {
  const { t } = useTranslation(["cheques", "dashboard", "transactions", "accounts", "common"]);
  const { locale } = useLocale();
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

  const secondaryBits = (cheque: Cheque): string => {
    const bits = [
      dueDateText(cheque),
      formatMoney(cheque.amount, cheque.currency, locale),
    ];
    if (cheque.cheque_number) bits.push(cheque.cheque_number);
    if (cheque.bank_name) bits.push(cheque.bank_name);
    return bits.join(" · ");
  };

  const statusChip = (cheque: Cheque) => {
    switch (cheque.status) {
      case "cashed":
        return (
          <Chip color="success" variant="outlined" size="small" label={t("cheques:statusCashed")} />
        );
      case "bounced":
        return (
          <Chip color="error" variant="outlined" size="small" label={t("cheques:statusBounced")} />
        );
      case "cancelled":
        return (
          <Chip
            variant="outlined"
            size="small"
            label={t("cheques:statusCancelled")}
            sx={{ opacity: 0.6 }}
          />
        );
      default:
        return <Chip variant="outlined" size="small" label={t("cheques:statusPending")} />;
    }
  };

  const renderRow = (cheque: Cheque) => {
    const isPending = cheque.status === "pending";
    const isBounced = cheque.status === "bounced";
    return (
      <ListItem key={cheque.id} disablePadding sx={{ mb: 1 }}>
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
              {statusChip(cheque)}
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="body1" noWrap>
                  {counterpartyText(cheque)}
                </Typography>
                <Typography variant="body2" color="text.secondary" noWrap>
                  {secondaryBits(cheque)}
                </Typography>
              </Box>
            </Box>

            <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, flexShrink: 0 }}>
              {isPending && (
                <>
                  <Button
                    variant="outlined"
                    size="small"
                    onClick={() => setCashTarget(cheque)}
                  >
                    {t("cheques:transitionCash")}
                  </Button>
                  <Button
                    color="inherit"
                    size="small"
                    onClick={() => setTransition({ kind: "bounce", cheque })}
                  >
                    {t("cheques:transitionBounce")}
                  </Button>
                  <Button
                    color="inherit"
                    size="small"
                    onClick={() => setTransition({ kind: "cancel", cheque })}
                  >
                    {t("cheques:transitionCancel")}
                  </Button>
                </>
              )}
              {/* D-09: post-hoc attach entry point from the row's embedded
                  attachments summary (07-04) — opens the AttachmentsDialog. */}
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
              {/* WR-04: delete ONLY pending cheques. A cashed/bounced/cancelled
                  cheque has (or had) a real ledger Transaction; deleting it and
                  re-creating via Undo would spawn a fresh pending cheque the user
                  could cash again, double-booking the entry. The server also
                  rejects a non-pending delete with 409. */}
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
            </Box>
          </Box>

          {isBounced && (
            <Typography variant="body2" color="error.main" sx={{ mt: 1 }}>
              {t("cheques:bouncedFollowUp")}
            </Typography>
          )}
        </Paper>
      </ListItem>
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
    return <List sx={{ mt: 2 }}>{filtered.map(renderRow)}</List>;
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
        <Typography variant="h4">{t("cheques:pageHeading")}</Typography>
        <Button variant="contained" startIcon={<AddIcon />} onClick={openCreateDialog}>
          {t("cheques:addCheque")}
        </Button>
      </Box>

      <Tabs
        value={tab}
        onChange={(_, next: ChequeDirection) => setTab(next)}
        sx={{ borderBottom: 1, borderColor: "divider" }}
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
