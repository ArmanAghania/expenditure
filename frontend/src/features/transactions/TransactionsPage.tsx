import { useMemo, useRef, useState, type ReactNode } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Container,
  IconButton,
  Snackbar,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import EditIcon from "@mui/icons-material/Edit";
import DeleteOutlinedIcon from "@mui/icons-material/DeleteOutlined";
import SwapHorizIcon from "@mui/icons-material/SwapHoriz";
import { useTranslation } from "react-i18next";
import {
  useTransactionsInfiniteQuery,
  useTransactionsSummaryQuery,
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
import { formatMoney, type CurrencyCode } from "../../lib/money/formatMoney";
import { addDecimals } from "../../lib/money/decimalMath";
import { useLocale } from "../locale/LocaleProvider";
import { FilterBar, filtersEqual } from "./FilterBar";
import { SummarySection } from "./SummarySection";
import { AddTransactionDialog } from "./AddTransactionDialog";
import { AttachmentIndicator } from "../shared/AttachmentIndicator";
import { Masthead, StatFigure } from "../../components/almanac";
import { useGSAP, stagger, prefersReducedMotion } from "../../motion";

// Dense screen-local ledger table column geometry (D-01) -- the header and
// every body row spread the SAME width tokens so the columns stay aligned
// (the PredictedVsActualCard grammar). Amount is the logical-end money cell.
const DATE_COL = { width: 92, flexShrink: 0 } as const;
const KIND_COL = { width: 36, flexShrink: 0 } as const;
const ACCOUNT_COL = { width: 108, flexShrink: 0 } as const;
const CATEGORY_COL = { flex: 1.4, minWidth: 0 } as const;
const AMOUNT_COL = { width: 120, flexShrink: 0, textAlign: "end" as const };
const NOTE_COL = { flex: 1, minWidth: 0 } as const;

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
  const theme = useTheme();
  // Below md the dense ledger REFLOWS into stacked blocks so no cell/button is off-screen.
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));
  const scope = useRef<HTMLDivElement>(null);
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
  // Call-time reduced-motion read (hard guard): suppresses the month-spend
  // hero's count-up; the row stagger + Masthead sweep self-guard the same way.
  const reducedMotion = prefersReducedMotion();

  // D-05 month-spend hero source (D-09: the SAME filter object as the list +
  // SummarySection). The summary is per-currency and NEVER blend-safe here, so
  // the hero is single-currency-guarded (Open Q1 -> Option a, LOCKED).
  const summaryQuery = useTransactionsSummaryQuery(filters);
  const spendByCategory = summaryQuery.data?.spend_by_category ?? {};
  const spendCurrencies = Object.keys(spendByCategory).filter(
    (currency) => spendByCategory[currency] && spendByCategory[currency].length > 0,
  );
  // Per-currency spend total: BigInt-exact addDecimals, a single null contribution
  // -> "" (formatMoney renders the neutral em-dash), never a false 0. NEVER
  // addDecimals across two different currencies.
  const spendTotalFor = (currency: string): string => {
    let acc = "0";
    for (const row of spendByCategory[currency]) {
      if (row.total == null) return "";
      acc = addDecimals(acc, row.total);
    }
    return acc;
  };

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

  // The ONE orchestrated load sequence (SP-2): the Masthead self-sweeps its
  // gold rule; here the dense ledger rows reveal in order. The stagger helper
  // self-guards reduced-motion (snaps to the final static state) at call time.
  useGSAP(
    () => {
      stagger(".ledger-row");
    },
    { scope, dependencies: [rows.length] },
  );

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
    const noteParts: string[] = [];
    if (row.note) noteParts.push(row.note);
    if (sourceName) noteParts.push(sourceName);

    const amountColor = isIncome ? "success.main" : isTransfer ? "text.secondary" : "text.primary";
    const amountNode = account ? (
      <bdi>
        {isIncome
          ? `+${formatMoney(row.amount, account.currency, locale)}`
          : formatMoney(row.amount, account.currency, locale)}
      </bdi>
    ) : null;
    const actionsNode = (
      <>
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
          <IconButton
            aria-label={t("transactions:deleteTooltip")}
            sx={{ width: 44, height: 44 }}
            onClick={() => handleDelete(row)}
          >
            <DeleteOutlinedIcon />
          </IconButton>
        </Tooltip>
      </>
    );

    // Mobile (<md): a stacked block — category + amount on line 1, date/kind/account/note
    // on line 2, and every action on its own line 3. Nothing scrolls, nothing clips.
    if (isMobile) {
      return (
        <Box
          key={row.id}
          className="ledger-row"
          sx={{
            display: "flex",
            flexDirection: "column",
            gap: 0.5,
            py: 1.5,
            borderBottom: `1px solid ${theme.palette.leaf.main}`,
          }}
        >
          <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 1 }}>
            <Typography variant="body1" component="div" sx={{ minWidth: 0, textAlign: "start" }} noWrap>
              {primary}
            </Typography>
            <Typography
              className="figure"
              component="div"
              variant="body1"
              sx={{ flexShrink: 0, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums", color: amountColor }}
            >
              {amountNode}
            </Typography>
          </Box>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap", minWidth: 0 }}>
            <Typography variant="body2" component="div" sx={{ color: "text.secondary" }} noWrap>
              {dateText}
            </Typography>
            {isTransfer && (
              <SwapHorizIcon fontSize="small" sx={{ color: "text.secondary" }} aria-label={t("transactions:transferBadgeLabel")} />
            )}
            {filters.account === undefined && account && (
              <Chip data-testid="account-chip" label={<bdi>{account.name}</bdi>} variant="outlined" size="small" />
            )}
            {noteParts.length > 0 && (
              <Typography variant="body2" component="div" sx={{ color: "text.secondary", minWidth: 0 }} noWrap>
                {noteParts.join(" · ")}
              </Typography>
            )}
          </Box>
          <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap" }}>{actionsNode}</Box>
        </Box>
      );
    }

    return (
      <Box
        key={row.id}
        className="ledger-row"
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 2,
          py: 1,
          // Surface swap (SP-6): the row sits flat on the panel with a leaf
          // hairline rule -- no elevated card wrapper.
          borderBottom: `1px solid ${theme.palette.leaf.main}`,
        }}
      >
        {/* date -- user's calendar via the sanctioned apiDate boundary (Pitfall 6). */}
        <Typography
          variant="body2"
          component="div"
          sx={{ ...DATE_COL, color: "text.secondary" }}
          noWrap
        >
          {dateText}
        </Typography>
        {/* kind = LIGHTER marker (D-02): the transfer glyph only; income and
            expense carry no marker -- the amount sign is the signal. */}
        <Box sx={{ ...KIND_COL, display: "flex", justifyContent: "center" }}>
          {isTransfer && (
            <Tooltip title={t("transactions:transferBadgeLabel")}>
              <SwapHorizIcon
                fontSize="small"
                sx={{ color: "text.secondary" }}
                aria-label={t("transactions:transferBadgeLabel")}
              />
            </Tooltip>
          )}
        </Box>
        {/* account chip -- shown only while the account filter is unset. */}
        <Box sx={ACCOUNT_COL}>
          {filters.account === undefined && account && (
            <Chip
              data-testid="account-chip"
              label={<bdi>{account.name}</bdi>}
              variant="outlined"
              size="small"
            />
          )}
        </Box>
        {/* category name (or the transfer direction line). */}
        <Typography
          variant="body1"
          component="div"
          sx={{ ...CATEGORY_COL, textAlign: "start" }}
          noWrap
        >
          {primary}
        </Typography>
        {/* amount (money, RULE A -- the single sanctioned sign-styling site):
            income success.main with explicit +; expense text.primary with
            formatMoney's own −; transfer legs text.secondary. Sign read from the
            amount string via the guard above, never numeric coercion. Mono <bdi>. */}
        <Typography
          className="figure"
          component="div"
          variant="body1"
          sx={{
            ...AMOUNT_COL,
            fontVariantNumeric: "tabular-nums",
            color: isIncome ? "success.main" : isTransfer ? "text.secondary" : "text.primary",
          }}
        >
          {account && (
            <bdi>
              {isIncome
                ? `+${formatMoney(row.amount, account.currency, locale)}`
                : formatMoney(row.amount, account.currency, locale)}
            </bdi>
          )}
        </Typography>
        {/* note + income source secondary text. */}
        <Typography
          variant="body2"
          component="div"
          sx={{ ...NOTE_COL, color: "text.secondary" }}
          noWrap
        >
          {noteParts.join(" · ")}
        </Typography>
        {/* row actions at the logical end -- 44×44 targets preserved. */}
        <Box sx={{ flexShrink: 0, display: "flex", alignItems: "center" }}>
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
      </Box>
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
        <Box sx={{ mt: 1 }}>
          {/* Header row -- microLabel columns on a leaf hairline (the dense
              screen-local ledger grammar). Hidden on mobile, where rows stack. */}
          <Box
            sx={{
              display: { xs: "none", md: "flex" },
              alignItems: "center",
              gap: 2,
              pb: 0.5,
              borderBottom: `1px solid ${theme.palette.leaf.main}`,
            }}
          >
            <Typography variant="microLabel" component="div" sx={{ ...DATE_COL, color: "text.secondary" }}>
              {t("transactions:col.date")}
            </Typography>
            <Typography variant="microLabel" component="div" sx={{ ...KIND_COL, color: "text.secondary" }}>
              {t("transactions:col.kind")}
            </Typography>
            <Typography variant="microLabel" component="div" sx={{ ...ACCOUNT_COL, color: "text.secondary" }}>
              {t("transactions:col.account")}
            </Typography>
            <Typography variant="microLabel" component="div" sx={{ ...CATEGORY_COL, color: "text.secondary" }}>
              {t("transactions:col.category")}
            </Typography>
            <Typography variant="microLabel" component="div" sx={{ ...AMOUNT_COL, color: "text.secondary" }}>
              {t("transactions:col.amount")}
            </Typography>
            <Typography variant="microLabel" component="div" sx={{ ...NOTE_COL, color: "text.secondary" }}>
              {t("transactions:col.note")}
            </Typography>
          </Box>
          {rows.map(renderRow)}
        </Box>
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
    <Container ref={scope} maxWidth="md" sx={{ py: 3 }}>
      {/* Compact almanac heading (SP-1): the serif Masthead title + gold sweep,
          with the primary "Add transaction" in the action slot. On the never-used
          empty state the CENTERED CTA is the sole focal point, so the header CTA
          yields to it (UI-SPEC §2 focal point). */}
      <Masthead
        title={t("transactions:pageHeading")}
        action={
          !isNeverUsedEmpty ? (
            <Button variant="contained" startIcon={<AddIcon />} onClick={openCreateDialog}>
              {t("transactions:addTransactionCta")}
            </Button>
          ) : undefined
        }
      />

      {/* D-05 month-spend hero -- the phase-15/16 hero position (between the
          Masthead and the filter bar / table). Load sequence: heading sweep ->
          hero settles -> rows stagger. */}
      {spendCurrencies.length === 1 ? (
        // Single currency (Open Q1 -> Option a, LOCKED): the one place a count-up
        // fires. NEUTRAL -- a month spend is NOT income, so it is never gold.
        <Box sx={{ mt: 2, mb: 3 }}>
          <StatFigure
            label={t("transactions:hero.monthSpend")}
            value={spendTotalFor(spendCurrencies[0])}
            currency={spendCurrencies[0] as CurrencyCode}
            countUp={spendTotalFor(spendCurrencies[0]) !== "" && !reducedMotion}
            emphasis="neutral"
          />
        </Box>
      ) : spendCurrencies.length > 1 ? (
        // Multi-currency: STATIC per-currency subtotals -- no count-up, no
        // blended single figure, never a cross-currency sum.
        <Box sx={{ mt: 2, mb: 3 }}>
          <Typography variant="microLabel" component="div" sx={{ color: "text.secondary" }}>
            {t("transactions:hero.monthSpend")}
          </Typography>
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 3, mt: 0.5 }}>
            {spendCurrencies.map((currency) => (
              <Typography
                key={currency}
                data-testid={`month-spend-${currency}`}
                variant="headlineFigure"
                component="div"
                className="figure"
                sx={{ color: "text.primary", fontVariantNumeric: "tabular-nums" }}
              >
                <bdi>{formatMoney(spendTotalFor(currency), currency as CurrencyCode, locale)}</bdi>
              </Typography>
            ))}
          </Box>
        </Box>
      ) : (
        <Box sx={{ mt: 2 }} />
      )}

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
