import { useState } from "react";
import {
  Container, Typography, Box, Select, MenuItem, Button, Snackbar, Alert,
  Dialog, DialogTitle, DialogContent, DialogActions, Chip, IconButton, Switch,
  Tooltip, Divider, TextField, FormControlLabel, CircularProgress,
} from "@mui/material";
import EditIcon from "@mui/icons-material/Edit";
import ArchiveIcon from "@mui/icons-material/Archive";
import UnarchiveIcon from "@mui/icons-material/Unarchive";
import AddIcon from "@mui/icons-material/Add";
import { useTranslation } from "react-i18next";
import { useForm, Controller } from "react-hook-form";
import {
  useAccountsQuery,
  useCreateAccount,
  useUpdateAccount,
  useArchiveAccount,
  useUnarchiveAccount,
  type Account,
} from "../../lib/api/useAccounts";
import { CURRENCY_OPTIONS } from "../../lib/currency/currencyOptions";
import { amountPatternFor } from "../../lib/money/formatMoney";
import { toEnglishDigits } from "../../lib/date/persianDigits";
import { Masthead, LedgerTable, type LedgerEntry } from "../../components/almanac";

type AccountFormValues = {
  name: string;
  currency: Account["currency"];
  opening_balance: string;
};

type SnackbarKind = "saved" | "saveError" | "archived" | "restored";
type SnackbarState = { open: boolean; kind: SnackbarKind; accountId?: number };

export function AccountsPage() {
  const { t } = useTranslation(["accounts", "common"]);
  const { data: accounts = [], isLoading, isError } = useAccountsQuery();
  const createAccount = useCreateAccount();
  const updateAccount = useUpdateAccount();
  const archiveAccount = useArchiveAccount();
  const unarchiveAccount = useUnarchiveAccount();

  const [showArchived, setShowArchived] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [snackbar, setSnackbar] = useState<SnackbarState>({ open: false, kind: "saved" });

  const {
    control,
    handleSubmit,
    reset,
    watch,
    formState: { isDirty, errors },
  } = useForm<AccountFormValues>({
    defaultValues: { name: "", currency: "IRR", opening_balance: "" },
  });

  const isEditMode = editingAccount !== null;
  const watchedName = watch("name");
  const watchedCurrency = watch("currency");
  const watchedBalance = watch("opening_balance");

  const isBalanceValid =
    !!watchedCurrency && amountPatternFor(watchedCurrency).test(watchedBalance.trim());
  const canSubmitCreate = watchedName.trim().length > 0 && isBalanceValid;

  const openCreateDialog = () => {
    setEditingAccount(null);
    reset({ name: "", currency: "IRR", opening_balance: "" });
    setDialogOpen(true);
  };

  const openEditDialog = (account: Account) => {
    setEditingAccount(account);
    reset({ name: account.name, currency: account.currency, opening_balance: account.opening_balance });
    setDialogOpen(true);
  };

  const closeDialog = () => setDialogOpen(false);

  const onSubmit = handleSubmit(async (values) => {
    try {
      if (isEditMode && editingAccount) {
        await updateAccount.mutateAsync({ id: editingAccount.id, name: values.name, currency: values.currency });
      } else {
        await createAccount.mutateAsync({
          name: values.name,
          currency: values.currency,
          opening_balance: values.opening_balance,
        });
      }
      setDialogOpen(false);
      setSnackbar({ open: true, kind: "saved" });
    } catch {
      setSnackbar({ open: true, kind: "saveError" });
    }
  });

  const handleArchive = async (id: number) => {
    try {
      await archiveAccount.mutateAsync(id);
      setSnackbar({ open: true, kind: "archived", accountId: id });
    } catch {
      setSnackbar({ open: true, kind: "saveError" });
    }
  };

  const handleUnarchive = async (id: number) => {
    try {
      await unarchiveAccount.mutateAsync(id);
      setSnackbar({ open: true, kind: "restored" });
    } catch {
      setSnackbar({ open: true, kind: "saveError" });
    }
  };

  const handleUndo = async () => {
    const accountId = snackbar.accountId;
    setSnackbar((s) => ({ ...s, open: false }));
    if (accountId == null) return;
    try {
      await unarchiveAccount.mutateAsync(accountId);
    } catch {
      setSnackbar({ open: true, kind: "saveError" });
    }
  };

  const closeSnackbar = () => setSnackbar((s) => ({ ...s, open: false }));

  const byName = (a: Account, b: Account) => a.name.localeCompare(b.name);
  const activeAccounts = accounts.filter((a) => !a.is_archived).sort(byName);
  const archivedAccounts = accounts.filter((a) => a.is_archived).sort(byName);

  // Every account row = an extended LedgerEntry: name label + currency-chip (+ archived
  // chip) meta at the logical start, the LIVE balance figure (formatted per-account
  // currency by the primitive), Edit + Archive|Unarchive at the logical end, and per-row
  // opacity dimming for archived rows. Archive/unarchive (reversible) is the ONLY removal
  // path -- no hard delete is introduced.
  const buildRows = (list: Account[]): LedgerEntry[] =>
    list.map((account) => ({
      label: account.name,
      figure: account.current_balance, // money, per-account currency (RULE A)
      currency: account.currency, // per-row currency drives formatMoney precision
      meta: (
        <>
          <Chip label={<bdi>{account.currency}</bdi>} variant="outlined" size="small" />
          {account.is_archived && (
            <Chip label={t("accounts:archivedChip")} size="small" sx={{ ms: 1 }} />
          )}
        </>
      ),
      sx: account.is_archived ? { opacity: 0.6 } : undefined,
      actions: (
        <>
          <Tooltip title={t("accounts:editTooltip")}>
            <IconButton
              aria-label={t("accounts:editTooltip")}
              sx={{ width: 44, height: 44 }}
              onClick={() => openEditDialog(account)}
            >
              <EditIcon />
            </IconButton>
          </Tooltip>
          {account.is_archived ? (
            <Tooltip title={t("accounts:unarchiveTooltip")}>
              <IconButton
                aria-label={t("accounts:unarchiveTooltip")}
                sx={{ width: 44, height: 44 }}
                onClick={() => handleUnarchive(account.id)}
              >
                <UnarchiveIcon />
              </IconButton>
            </Tooltip>
          ) : (
            <Tooltip title={t("accounts:archiveTooltip")}>
              <IconButton
                aria-label={t("accounts:archiveTooltip")}
                sx={{ width: 44, height: 44 }}
                onClick={() => handleArchive(account.id)}
              >
                <ArchiveIcon />
              </IconButton>
            </Tooltip>
          )}
        </>
      ),
    }));

  const columns = [
    { label: t("accounts:col.name") },
    { label: t("accounts:col.balance"), align: "end" as const },
  ];

  const dialog = (
    <Dialog open={dialogOpen} onClose={closeDialog} fullWidth maxWidth="xs">
      <DialogTitle>{isEditMode ? t("accounts:editDialogTitle") : t("accounts:addDialogTitle")}</DialogTitle>
      <DialogContent>
        <Controller
          name="name"
          control={control}
          rules={{ required: true }}
          render={({ field }) => (
            <TextField
              {...field}
              label={t("accounts:nameFieldLabel")}
              fullWidth
              margin="normal"
              required
              error={!!errors.name}
              helperText={errors.name ? t("accounts:validationNameRequired") : undefined}
            />
          )}
        />
        <Typography variant="body2" sx={{ mt: 2 }}>
          {t("accounts:currencyFieldLabel")}
        </Typography>
        <Controller
          name="currency"
          control={control}
          render={({ field }) => (
            <Select {...field} fullWidth>
              {CURRENCY_OPTIONS.map((opt) => (
                <MenuItem key={opt.code} value={opt.code}>
                  {t(opt.labelKey)}
                </MenuItem>
              ))}
            </Select>
          )}
        />
        <Controller
          name="opening_balance"
          control={control}
          render={({ field }) => {
            const showInvalidAmount =
              !isEditMode && watchedBalance.trim().length > 0 && !isBalanceValid;
            return (
              <TextField
                {...field}
                onChange={(e) => field.onChange(toEnglishDigits(e.target.value))}
                label={t("accounts:openingBalanceFieldLabel")}
                fullWidth
                margin="normal"
                disabled={isEditMode}
                error={showInvalidAmount}
                helperText={
                  isEditMode
                    ? t("accounts:openingBalanceReadonlyHelper")
                    : showInvalidAmount
                      ? t("accounts:validationInvalidAmount")
                      : undefined
                }
                slotProps={{ htmlInput: { dir: "ltr", inputMode: "decimal" } }}
              />
            );
          }}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={closeDialog}>{t("accounts:cancelButton")}</Button>
        <Button variant="contained" onClick={onSubmit} disabled={isEditMode ? !isDirty : !canSubmitCreate}>
          {isEditMode ? t("accounts:saveButton") : t("accounts:addButton")}
        </Button>
      </DialogActions>
    </Dialog>
  );

  const snackbarMessage = (): string => {
    switch (snackbar.kind) {
      case "saved":
        return t("accounts:savedFeedback");
      case "saveError":
        return t("accounts:saveErrorFeedback");
      case "archived":
        return t("accounts:archivedFeedback");
      case "restored":
        return t("accounts:restoredFeedback");
    }
  };

  const feedback = (
    <Snackbar open={snackbar.open} autoHideDuration={4000} onClose={closeSnackbar}>
      <Alert
        severity={snackbar.kind === "saveError" ? "error" : "success"}
        action={
          snackbar.kind === "archived" ? (
            <Button color="inherit" size="small" onClick={handleUndo}>
              {t("accounts:undoAction")}
            </Button>
          ) : undefined
        }
      >
        {snackbarMessage()}
      </Alert>
    </Snackbar>
  );

  if (isLoading) {
    return (
      <Container maxWidth="sm" sx={{ py: 3 }}>
        <Box sx={{ display: "flex", justifyContent: "center", mt: 6 }}>
          <CircularProgress aria-label={t("accounts:loadingLabel")} />
        </Box>
      </Container>
    );
  }

  if (isError) {
    return (
      <Container maxWidth="sm" sx={{ py: 3 }}>
        <Box sx={{ mt: 6 }}>
          <Alert severity="error">{t("common:genericError")}</Alert>
        </Box>
      </Container>
    );
  }

  if (accounts.length === 0) {
    return (
      <Container maxWidth="sm" sx={{ py: 3 }}>
        <Box sx={{ textAlign: "center", mt: 6 }}>
          <Typography variant="h4" gutterBottom>
            {t("accounts:emptyStateHeading")}
          </Typography>
          <Typography variant="body1" gutterBottom>
            {t("accounts:emptyStateBody")}
          </Typography>
          <Button variant="contained" startIcon={<AddIcon />} onClick={openCreateDialog} sx={{ mt: 2 }}>
            {t("accounts:addAccountCta")}
          </Button>
        </Box>
        {dialog}
        {feedback}
      </Container>
    );
  }

  return (
    <Container maxWidth="sm" sx={{ py: 3 }}>
      <Masthead
        title={t("accounts:pageHeading")}
        action={
          <Button variant="contained" startIcon={<AddIcon />} onClick={openCreateDialog}>
            {t("accounts:addAccountCta")}
          </Button>
        }
      />

      <Box sx={{ mt: 3 }}>
        <LedgerTable
          columns={columns}
          rows={buildRows(activeAccounts)}
          loadingLabel={t("accounts:loadingLabel")}
          emptyHeading={t("accounts:emptyStateHeading")}
          emptyBody={t("accounts:emptyStateBody")}
        />
      </Box>

      <FormControlLabel
        sx={{ mt: 2 }}
        control={<Switch checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />}
        label={t("accounts:showArchivedToggle")}
      />

      {showArchived && archivedAccounts.length > 0 && (
        <>
          <Divider sx={{ my: 2 }} />
          <LedgerTable columns={columns} rows={buildRows(archivedAccounts)} />
        </>
      )}

      {dialog}
      {feedback}
    </Container>
  );
}
