import { useMemo, useState, type ReactNode } from "react";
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
  Paper,
  Snackbar,
  Tooltip,
  Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import EditIcon from "@mui/icons-material/Edit";
import DeleteOutlinedIcon from "@mui/icons-material/DeleteOutlined";
import SwapHorizIcon from "@mui/icons-material/SwapHoriz";
import { useTranslation } from "react-i18next";
import {
  useTransactionsInfiniteQuery,
  useDeleteTransaction,
  useCreateTransaction,
  useDeleteTransfer,
  useCreateTransfer,
  type Transaction,
  type TransactionFilters,
} from "../../lib/api/useTransactions";
import { useAccountsQuery } from "../../lib/api/useAccounts";
import { useCategoriesQuery } from "../../lib/api/useCategories";
import { useIncomeSourcesQuery } from "../../lib/api/useIncomeSources";
import { useUserSettingsQuery } from "../../lib/api/useUserSettings";
import { thisMonthRange, apiToDateObject } from "../../lib/date/apiDate";
import { useCalendarConfig, type CalendarPref } from "../../lib/date/dateAdapter";
import { formatMoney } from "../../lib/money/formatMoney";
import { useLocale } from "../locale/LocaleProvider";
import { FilterBar, filtersEqual } from "./FilterBar";
import { SummarySection } from "./SummarySection";
import { AddTransactionDialog } from "./AddTransactionDialog";
import { AttachmentIndicator } from "../shared/AttachmentIndicator";

// D-09: the phase's single combined daily-use surface -- heading+CTA, filter
// bar (TXN-06), per-currency reporting summary (TXN-05/INCOME-02), infinite
// transaction list, the D-08 dialog mount, and reversible-by-default
// deletion. ONE filter state object feeds FilterBar, SummarySection AND the
// infinite list query -- same reference, same serialization.

type DialogState = {
  open: boolean;
  editTarget: Transaction | null;
  transferLegs: Transaction[] | null;
};

type SnackbarState = {
  open: boolean;
  messageKey: string; // fully-qualified i18n key (namespace included)
  severity: "success" | "error";
  undo?: (() => Promise<void>) | null;
};

// Undo re-creation sends the wire's POSITIVE decimal string + kind: strip the
// sign only -- string operation, never a numeric coercion (Pitfall 5).
function unsignedAmount(amount: string): string {
  return amount.replace(/^[-+]/, "");
}

export function TransactionsPage() {
  const { t } = useTranslation(["transactions", "common"]);
  const { locale } = useLocale();
  const { data: settings } = useUserSettingsQuery();
  // Same source as AddTransactionDialog: the persisted calendar_pref, with a
  // locale-derived guess before the settings query resolves.
  const calendarPref: CalendarPref =
    settings?.calendar_pref ?? (locale === "fa" ? "jalali" : "gregorian");
  const { calendar, locale: dateLocale } = useCalendarConfig(calendarPref);

  // Default range: "this month" in the USER'S calendar (a Jalali month
  // boundary for jalali users -- thisMonthRange handles the conversion).
  const defaultFilters = useMemo<TransactionFilters>(
    () => thisMonthRange(calendarPref),
    [calendarPref],
  );
  const [touchedFilters, setTouchedFilters] = useState<TransactionFilters | null>(null);
  // THE one filter state object (D-09). Until the user touches a control it
  // tracks the defaults (so a late-loading calendar_pref re-derives them).
  const filters = touchedFilters ?? defaultFilters;
  const isDefaultFilters = filtersEqual(filters, defaultFilters);

  const listQuery = useTransactionsInfiniteQuery(filters);
  const { data: accounts = [] } = useAccountsQuery();
  const { data: expenseCategories = [] } = useCategoriesQuery("expense");
  const { data: incomeCategories = [] } = useCategoriesQuery("income");
  const { data: incomeSources = [] } = useIncomeSourcesQuery();

  const deleteTransaction = useDeleteTransaction();
  const createTransaction = useCreateTransaction();
  const deleteTransfer = useDeleteTransfer();
  const createTransfer = useCreateTransfer();

  const [dialogState, setDialogState] = useState<DialogState>({
    open: false,
    editTarget: null,
    transferLegs: null,
  });
  const [snackbar, setSnackbar] = useState<SnackbarState>({
    open: false,
    messageKey: "",
    severity: "success",
  });

  // Rows render newest-first straight from the API's `-date, -id` ordering,
  // across ALL loaded pages.
  const rows: Transaction[] = listQuery.data?.pages.flatMap((page) => page.results) ?? [];

  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const categoryNameById = new Map(
    [...expenseCategories, ...incomeCategories].map((c) => [c.id, c.name]),
  );
  const sourceNameById = new Map(incomeSources.map((s) => [s.id, s.name]));

  const openCreateDialog = () =>
    setDialogState({ open: true, editTarget: null, transferLegs: null });
  const closeDialog = () => setDialogState((s) => ({ ...s, open: false }));

  const handleEdit = (row: Transaction) => {
    if (row.kind === "transfer" && row.transfer_group) {
      // Pair edit (either leg): find BOTH legs among the loaded pages by
      // transfer_group. Documented fallback: when the peer leg lives on a
      // page the user hasn't loaded, pass the single leg -- the dialog
      // prefills what that leg carries and leaves the missing side empty.
      const legs = rows.filter((r) => r.transfer_group === row.transfer_group);
      setDialogState({
        open: true,
        editTarget: null,
        transferLegs: legs.length > 0 ? legs : [row],
      });
    } else {
      setDialogState({ open: true, editTarget: row, transferLegs: null });
    }
  };

  const handleDelete = async (row: Transaction) => {
    if (row.kind === "transfer" && row.transfer_group) {
      // Pair-level delete from EITHER leg (T-04-27: never a per-leg delete).
      // Capture the original legs BEFORE the mutation fires.
      const legs = rows.filter((r) => r.transfer_group === row.transfer_group);
      const fromLeg = legs.find((l) => l.amount.startsWith("-"));
      const toLeg = legs.find((l) => !l.amount.startsWith("-"));
      try {
        await deleteTransfer.mutateAsync(row.transfer_group);
        const undo =
          fromLeg && toLeg
            ? async () => {
                await createTransfer.mutateAsync({
                  from_account: fromLeg.account,
                  to_account: toLeg.account,
                  amount: unsignedAmount(toLeg.amount),
                  date: fromLeg.date,
                  note: fromLeg.note,
                });
              }
            : null; // peer leg not loaded: the pair can't be reconstructed
        setSnackbar({
          open: true,
          messageKey: "transactions:transferDeleted",
          severity: "success",
          undo,
        });
      } catch {
        setSnackbar({ open: true, messageKey: "common:genericError", severity: "error" });
      }
    } else {
      const original = row; // captured BEFORE the mutation fires
      try {
        await deleteTransaction.mutateAsync(row.id);
        const undo = async () => {
          await createTransaction.mutateAsync({
            kind: original.kind as "expense" | "income",
            account: original.account,
            category: original.category as number,
            ...(original.income_source != null ? { income_source: original.income_source } : {}),
            amount: unsignedAmount(original.amount),
            date: original.date,
            note: original.note,
          });
        };
        setSnackbar({
          open: true,
          messageKey: "transactions:transactionDeleted",
          severity: "success",
          undo,
        });
      } catch {
        setSnackbar({
          open: true,
          messageKey: "transactions:transactionDeleteError",
          severity: "error",
        });
      }
    }
  };

  const handleUndo = async () => {
    const undo = snackbar.undo;
    setSnackbar((s) => ({ ...s, open: false }));
    if (!undo) return;
    try {
      await undo();
    } catch {
      setSnackbar({ open: true, messageKey: "common:genericError", severity: "error" });
    }
  };

  const handleSaved = (key: "transactionSaved" | "transferSaved") =>
    setSnackbar({ open: true, messageKey: `transactions:${key}`, severity: "success" });
  const handleError = (key: "transactionSaveError" | "transferSaveError") =>
    setSnackbar({ open: true, messageKey: `transactions:${key}`, severity: "error" });

  const closeSnackbar = () => setSnackbar((s) => ({ ...s, open: false }));

  const renderRow = (row: Transaction) => {
    const account = accountById.get(row.account);
    const isTransfer = row.kind === "transfer";
    const isIncome = row.kind === "income";
    const outgoing = row.amount.startsWith("-");
    const primary = isTransfer
      ? t(outgoing ? "transactions:transferToRow" : "transactions:transferFromRow", {
          account: row.transfer_peer_account_name ?? "",
        })
      : row.category != null
        ? (categoryNameById.get(row.category) ?? "")
        : "";
    // Dates render in the user's calendar via the sanctioned apiDate
    // boundary -- never the JS Date constructor/toLocaleDateString (Pitfall 6).
    // "YYYY/MM/DD" is the picker's own default format string, so input and
    // display stay consistent (UI-SPEC Numeral & Locale Display Rules).
    const dateText = apiToDateObject(row.date, calendar, dateLocale).format("YYYY/MM/DD");
    const sourceName =
      isIncome && row.income_source != null ? sourceNameById.get(row.income_source) : undefined;
    const secondaryParts = [dateText];
    if (row.note) secondaryParts.push(row.note);
    if (sourceName) secondaryParts.push(sourceName);

    return (
      <ListItem key={row.id} disablePadding sx={{ mb: 1 }}>
        <Paper
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
            p: 2,
            gap: 1,
          }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0 }}>
            {isTransfer && (
              <Tooltip title={t("transactions:transferBadgeLabel")}>
                <SwapHorizIcon
                  fontSize="small"
                  sx={{ color: "text.secondary" }}
                  aria-label={t("transactions:transferBadgeLabel")}
                />
              </Tooltip>
            )}
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="body1" noWrap>
                {primary}
              </Typography>
              <Typography variant="body2" sx={{ color: "text.secondary" }} noWrap>
                {secondaryParts.join(" · ")}
              </Typography>
            </Box>
            {filters.account === undefined && account && (
              <Chip
                data-testid="account-chip"
                label={<bdi>{account.name}</bdi>}
                variant="outlined"
                size="small"
              />
            )}
          </Box>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            {account && (
              <Typography
                variant="body1"
                sx={{
                  textAlign: "end",
                  // Signed-amount color rule (Pitfall 5 -- the single
                  // sanctioned sign-styling location): expense text.primary
                  // with formatMoney's own −; income success.main with an
                  // explicit + prefix; transfer legs text.secondary, signed.
                  color: isIncome ? "success.main" : isTransfer ? "text.secondary" : "text.primary",
                }}
              >
                <bdi>
                  {isIncome
                    ? `+${formatMoney(row.amount, account.currency, locale)}`
                    : formatMoney(row.amount, account.currency, locale)}
                </bdi>
              </Typography>
            )}
            {/* D-09: the post-hoc attach entry point, derived from the row's
                embedded attachments summary (07-04) — opens the AttachmentsDialog. */}
            <AttachmentIndicator
              target={{ type: "transaction", id: row.id }}
              summary={row.attachments ?? []}
              subtitle={primary}
            />
            <Tooltip title={t("transactions:editTooltip")}>
              <IconButton
                aria-label={t("transactions:editTooltip")}
                sx={{ width: 44, height: 44 }}
                onClick={() => handleEdit(row)}
              >
                <EditIcon />
              </IconButton>
            </Tooltip>
            <Tooltip title={t("transactions:deleteTooltip")}>
              {/* Neutral trash icon: deletion is reversible via Undo, so the
                  Destructive color stays reserved (UI-SPEC Color section). */}
              <IconButton
                aria-label={t("transactions:deleteTooltip")}
                sx={{ width: 44, height: 44 }}
                onClick={() => handleDelete(row)}
              >
                <DeleteOutlinedIcon />
              </IconButton>
            </Tooltip>
          </Box>
        </Paper>
      </ListItem>
    );
  };

  // Four DISTINCT list states (house style since the Phase 3 review fix):
  // initial loading / error / never-used empty / filtered empty -- the two
  // empty states never share copy.
  const isNeverUsedEmpty =
    !listQuery.isLoading && !listQuery.isError && rows.length === 0 && isDefaultFilters;

  let listArea: ReactNode;
  if (listQuery.isLoading) {
    listArea = (
      <Box sx={{ display: "flex", justifyContent: "center", mt: 6 }}>
        <CircularProgress aria-label={t("transactions:loadingLabel")} />
      </Box>
    );
  } else if (listQuery.isError) {
    listArea = (
      <Box sx={{ mt: 4 }}>
        <Alert severity="error">{t("common:genericError")}</Alert>
      </Box>
    );
  } else if (isNeverUsedEmpty) {
    listArea = (
      <Box sx={{ textAlign: "center", mt: 6 }}>
        <Typography variant="h4" gutterBottom>
          {t("transactions:emptyHeading")}
        </Typography>
        <Typography variant="body1" gutterBottom>
          {t("transactions:emptyBody")}
        </Typography>
        <Button variant="contained" startIcon={<AddIcon />} onClick={openCreateDialog} sx={{ mt: 2 }}>
          {t("transactions:addTransactionCta")}
        </Button>
      </Box>
    );
  } else if (rows.length === 0) {
    listArea = (
      <Box sx={{ textAlign: "center", mt: 6 }}>
        <Typography variant="h6" gutterBottom>
          {t("transactions:filteredEmptyHeading")}
        </Typography>
        <Button onClick={() => setTouchedFilters(null)}>{t("transactions:clearFilters")}</Button>
      </Box>
    );
  } else {
    listArea = (
      <>
        <List>{rows.map(renderRow)}</List>
        {listQuery.isFetchingNextPage ? (
          <Box sx={{ display: "flex", justifyContent: "center", my: 2 }}>
            <CircularProgress size={24} />
          </Box>
        ) : listQuery.hasNextPage ? (
          <Box sx={{ display: "flex", justifyContent: "center", my: 2 }}>
            {/* Follow DRF's `next` cursor one page at a time (Pitfall 7). */}
            <Button onClick={() => listQuery.fetchNextPage()}>
              {t("transactions:loadMore")}
            </Button>
          </Box>
        ) : null}
      </>
    );
  }

  return (
    <Container maxWidth="md" sx={{ py: 3 }}>
      <Box
        sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 2 }}
      >
        <Typography variant="h4">{t("transactions:pageHeading")}</Typography>
        {/* On the never-used empty state the CENTERED CTA is the sole focal
            point, so the header CTA yields to it (UI-SPEC §2 focal point). */}
        {!isNeverUsedEmpty && (
          <Button variant="contained" startIcon={<AddIcon />} onClick={openCreateDialog}>
            {t("transactions:addTransactionCta")}
          </Button>
        )}
      </Box>

      <FilterBar
        filters={filters}
        onChange={setTouchedFilters}
        defaultFilters={defaultFilters}
      />
      <SummarySection filters={filters} />
      {listArea}

      <AddTransactionDialog
        open={dialogState.open}
        onClose={closeDialog}
        editTarget={dialogState.editTarget}
        transferLegs={dialogState.transferLegs}
        onSaved={handleSaved}
        onError={handleError}
      />

      <Snackbar open={snackbar.open} autoHideDuration={4000} onClose={closeSnackbar}>
        <Alert
          severity={snackbar.severity}
          action={
            snackbar.undo ? (
              <Button color="inherit" size="small" onClick={handleUndo}>
                {t("transactions:undoAction")}
              </Button>
            ) : undefined
          }
        >
          {snackbar.messageKey ? t(snackbar.messageKey) : ""}
        </Alert>
      </Snackbar>
    </Container>
  );
}
