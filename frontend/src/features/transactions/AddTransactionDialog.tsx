import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  InputAdornment,
  MenuItem,
  Snackbar,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { useTranslation } from "react-i18next";
import { Controller, useForm } from "react-hook-form";
import DatePicker, { DateObject } from "react-multi-date-picker";
import { useAccountsQuery, type Account } from "../../lib/api/useAccounts";
import { useCategoriesQuery } from "../../lib/api/useCategories";
import { useIncomeSourcesQuery, type IncomeSource } from "../../lib/api/useIncomeSources";
import { useUserSettingsQuery } from "../../lib/api/useUserSettings";
import {
  useCreateTransaction,
  useUpdateTransaction,
  useCreateTransfer,
  useUpdateTransfer,
  type Transaction,
} from "../../lib/api/useTransactions";
import { amountPatternFor } from "../../lib/money/formatMoney";
import { toEnglishDigits } from "../../lib/date/persianDigits";
import { dateObjectToApi, apiToDateObject } from "../../lib/date/apiDate";
import { useCalendarConfig, type CalendarPref } from "../../lib/date/dateAdapter";
import { useLocale } from "../locale/LocaleProvider";
import {
  AttachmentUploader,
  type AttachmentUploaderHandle,
} from "../shared/AttachmentUploader";
import { AttachmentGallery } from "../shared/AttachmentGallery";
import { DeleteAttachmentConfirm } from "../shared/DeleteAttachmentConfirm";
import { type Attachment, type AttachmentTarget } from "../../lib/api/useAttachments";
import { useResponsiveDialogProps } from "../../lib/ui/useResponsiveDialogProps";

// D-08: ONE dialog covers create + edit for all three transaction kinds. The
// type toggle adapts the visible fields per the UI-SPEC §2e field matrix:
//   expense  -> account + category(expense) + amount + date + note
//   income   -> account + category(income) + income source + amount + date + note
//   transfer -> from account + to account + amount + date + note (no category)

type TransactionKindChoice = "expense" | "income" | "transfer";

export type AddTransactionDialogProps = {
  open: boolean;
  onClose: () => void;
  editTarget?: Transaction | null; // undefined/null = create mode
  transferLegs?: Transaction[] | null; // when editing a transfer: both legs (pair edit)
  onSaved: (message: "transactionSaved" | "transferSaved") => void;
  onError: (message: "transactionSaveError" | "transferSaveError") => void;
};

type TransactionFormValues = {
  account: number | "";
  from_account: number | "";
  to_account: number | "";
  category: number | "";
  income_source: number | "";
  amount: string;
  date: DateObject | null;
  note: string;
};

const EMPTY_FORM: Omit<TransactionFormValues, "date"> & { date: DateObject | null } = {
  account: "",
  from_account: "",
  to_account: "",
  category: "",
  income_source: "",
  amount: "",
  date: null,
  note: "",
};

/**
 * Wire amounts are SIGNED decimal strings at full storage precision (3
 * places, e.g. "-5000.000"). The amount input shows the UNSIGNED magnitude
 * with trailing fractional zeros trimmed ("5000") so the prefill satisfies
 * the per-currency unsigned pattern (IRR allows 0 decimal places). String
 * operations only -- amounts are never coerced to a JS numeric type (Pitfall 5).
 */
function wireAmountToInput(amount: string): string {
  const unsigned = amount.replace(/^[-+]/, "");
  if (!unsigned.includes(".")) return unsigned;
  return unsigned.replace(/0+$/, "").replace(/\.$/, "");
}

export function AddTransactionDialog({
  open,
  onClose,
  editTarget = null,
  transferLegs = null,
  onSaved,
  onError,
}: AddTransactionDialogProps) {
  const { t } = useTranslation(["transactions", "accounts", "common"]);
  const dialogProps = useResponsiveDialogProps();
  const { locale } = useLocale();
  const { data: settings } = useUserSettingsQuery();
  // Same source as SettingsPage: the persisted UserSettings.calendar_pref;
  // pre-load fallback is the locale-derived guess (see dateAdapter.ts note).
  const calendarPref: CalendarPref =
    settings?.calendar_pref ?? (locale === "fa" ? "jalali" : "gregorian");
  const { calendar, locale: dateLocale } = useCalendarConfig(calendarPref);

  const { data: accounts = [] } = useAccountsQuery();
  const { data: expenseCategories = [] } = useCategoriesQuery("expense");
  const { data: incomeCategories = [] } = useCategoriesQuery("income");
  const { data: incomeSources = [] } = useIncomeSourcesQuery();

  const createTransaction = useCreateTransaction();
  const updateTransaction = useUpdateTransaction();
  const createTransfer = useCreateTransfer();
  const updateTransfer = useUpdateTransfer();

  const isTransferEdit = (transferLegs?.length ?? 0) > 0;
  const isEditMode = editTarget != null || isTransferEdit;

  const [kind, setKind] = useState<TransactionKindChoice>("expense");

  // D-08 inline attachments. In create mode the staged uploader holds files
  // client-side; its `uploadStaged` handle is fired AFTER the parent record
  // saves (see onSubmit) so receipts hang off the freshly-minted row id — the
  // attachment section adds NO field to the transaction payload. In edit mode
  // the gallery + an immediate uploader manage the saved row's attachments.
  const uploaderRef = useRef<AttachmentUploaderHandle>(null);
  // Set by the staged uploader's onError so a failed upload keeps the dialog
  // open (the record is already saved — T-07-13) with the error surfaced.
  const uploadErrorRef = useRef(false);
  const [pendingDelete, setPendingDelete] = useState<Attachment | null>(null);
  const [attachToast, setAttachToast] = useState<{
    open: boolean;
    message: string;
    severity: "success" | "error";
  }>({ open: false, message: "", severity: "success" });

  const notifyAttach = (message: string, severity: "success" | "error") =>
    setAttachToast({ open: true, message, severity });
  const closeAttachToast = () => setAttachToast((s) => ({ ...s, open: false }));

  // Attachments hang off a single ledger row, so the inline section targets a
  // saved transaction (edit mode). A transfer is two rewritten legs, so the
  // section is hidden for transfers (post-hoc attach on a leg row still works
  // via the list indicator, D-09).
  const attachmentTarget: AttachmentTarget | null = editTarget
    ? { type: "transaction", id: editTarget.id }
    : null;

  const {
    control,
    handleSubmit,
    reset,
    setValue,
    setError,
    watch,
    formState: { isDirty, errors },
  } = useForm<TransactionFormValues>({ defaultValues: { ...EMPTY_FORM } });

  // (Re-)derive the form state whenever the dialog opens or its target
  // changes. calendar/dateLocale are memoized per calendarPref, so a late
  // settings load re-derives the prefill in the user's real calendar.
  useEffect(() => {
    if (!open) return;
    if (isTransferEdit && transferLegs) {
      // From = the NEGATIVE (outgoing) leg's account; To = the positive
      // (incoming) leg's -- derived from the amount sign, not array order.
      // Single-leg fallback (04-09 contract): when the peer leg isn't among
      // the caller's loaded rows, the one available leg prefills what it
      // can and the missing side stays empty for the user to re-pick.
      const negLeg = transferLegs.find((leg) => leg.amount.startsWith("-"));
      const posLeg = transferLegs.find((leg) => !leg.amount.startsWith("-"));
      const anchorLeg = negLeg ?? posLeg ?? transferLegs[0];
      setKind("transfer");
      reset({
        ...EMPTY_FORM,
        from_account: negLeg?.account ?? "",
        to_account: posLeg?.account ?? "",
        amount: wireAmountToInput((posLeg ?? anchorLeg).amount),
        date: apiToDateObject(anchorLeg.date, calendar, dateLocale),
        note: anchorLeg.note ?? "",
      });
    } else if (editTarget) {
      setKind(editTarget.kind === "income" ? "income" : "expense");
      reset({
        ...EMPTY_FORM,
        account: editTarget.account,
        category: editTarget.category ?? "",
        income_source: editTarget.income_source ?? "",
        amount: wireAmountToInput(editTarget.amount),
        date: apiToDateObject(editTarget.date, calendar, dateLocale),
        note: editTarget.note ?? "",
      });
    } else {
      setKind("expense");
      reset({
        ...EMPTY_FORM,
        date: new DateObject({ calendar, locale: dateLocale }), // default: today
      });
    }
  }, [open, editTarget, transferLegs, isTransferEdit, calendar, dateLocale, reset]);

  const watchedAccount = watch("account");
  const watchedFrom = watch("from_account");
  const watchedTo = watch("to_account");
  const watchedCategory = watch("category");
  const watchedSource = watch("income_source");
  const watchedAmount = watch("amount");
  const watchedDate = watch("date");

  const accountById = (id: number | ""): Account | undefined =>
    typeof id === "number" ? accounts.find((a) => a.id === id) : undefined;

  const activeAccounts = accounts.filter((a) => !a.is_archived);
  const activeSources = incomeSources.filter((s) => !s.is_archived);

  // D-05: archived entities are hidden from pickers for NEW transactions;
  // when editing a row that references a now-archived entity, that entity
  // stays selectable, labeled with the Archived suffix. (Categories have no
  // archive flag in the current model, so only accounts/sources apply.)
  const accountLabel = (a: Account): string =>
    a.is_archived ? `${a.name} (${t("accounts:archivedChip")})` : a.name;
  const sourceLabel = (s: IncomeSource): string =>
    s.is_archived ? `${s.name} (${t("accounts:archivedChip")})` : s.name;

  const accountOptionsFor = (referencedId: number | ""): Account[] => {
    if (isEditMode && typeof referencedId === "number") {
      const referenced = accounts.find((a) => a.id === referencedId);
      if (referenced?.is_archived) return [...activeAccounts, referenced];
    }
    return activeAccounts;
  };

  const sourceOptions = (() => {
    if (isEditMode && typeof watchedSource === "number") {
      const referenced = incomeSources.find((s) => s.id === watchedSource);
      if (referenced?.is_archived) return [...activeSources, referenced];
    }
    return activeSources;
  })();

  // Same-currency transfer rule (UI-SPEC §2e): the To picker only ever offers
  // active accounts sharing the From account's currency, minus the From
  // account itself -- structural prevention over validation errors.
  const fromAccount = accountById(watchedFrom);
  const toOptions = fromAccount
    ? accountOptionsFor(watchedTo).filter(
        (a) => a.id !== fromAccount.id && a.currency === fromAccount.currency,
      )
    : [];
  const toDisabled = !fromAccount || toOptions.length === 0;

  const currencyAccount = kind === "transfer" ? fromAccount : accountById(watchedAccount);
  const currencyCode = currencyAccount?.currency;

  // Unsigned amount validation: the wire format is a positive decimal string
  // + kind (Pitfall 5), so the input never accepts a sign, and the decimal
  // places follow the selected (or From) account's currency.
  const trimmedAmount = watchedAmount.trim();
  const matchesPattern = currencyCode
    ? amountPatternFor(currencyCode, "unsigned").test(trimmedAmount)
    : /^\d+(\.\d+)?$/.test(trimmedAmount);
  const isZeroAmount = /^0*(\.0*)?$/.test(trimmedAmount);
  const showInvalidAmount = trimmedAmount.length > 0 && !matchesPattern;
  const showZeroAmount = trimmedAmount.length > 0 && matchesPattern && isZeroAmount;
  const isAmountValid = trimmedAmount.length > 0 && matchesPattern && !isZeroAmount;

  const requiredValid =
    kind === "transfer"
      ? watchedFrom !== "" && watchedTo !== "" && isAmountValid && watchedDate != null
      : kind === "income"
        ? watchedAccount !== "" &&
          watchedCategory !== "" &&
          watchedSource !== "" && // D-04: BOTH category and income source
          isAmountValid &&
          watchedDate != null
        : watchedAccount !== "" && watchedCategory !== "" && isAmountValid && watchedDate != null;

  const primaryDisabled = isEditMode ? !isDirty || !requiredValid : !requiredValid;

  const handleKindChange = (_: unknown, next: TransactionKindChoice | null) => {
    if (!next || next === kind) return;
    // Switching type preserves amount/date/note; account/category/source
    // reset only if invalid for the new type (UI-SPEC §2e). The category
    // lists are type-scoped, so an expense<->income switch always resets it.
    if (next !== "transfer" && kind !== "transfer") {
      setValue("category", "");
    }
    setKind(next);
  };

  const onSubmit = handleSubmit(async (values) => {
    const isTransfer = kind === "transfer";
    try {
      const date = values.date ? dateObjectToApi(values.date) : "";
      if (isTransfer) {
        const payload = {
          from_account: values.from_account as number,
          to_account: values.to_account as number,
          amount: values.amount.trim(),
          date,
          note: values.note,
        };
        if (isTransferEdit && transferLegs?.[0]?.transfer_group) {
          await updateTransfer.mutateAsync({
            transfer_group: transferLegs[0].transfer_group,
            ...payload,
          });
        } else {
          await createTransfer.mutateAsync(payload);
        }
        onSaved("transferSaved");
        onClose();
      } else {
        const txnKind = kind === "income" ? ("income" as const) : ("expense" as const);
        const base = {
          account: values.account as number,
          category: values.category as number,
          ...(txnKind === "income" ? { income_source: values.income_source as number } : {}),
          amount: values.amount.trim(),
          date,
          note: values.note,
        };
        if (editTarget) {
          await updateTransaction.mutateAsync({ id: editTarget.id, ...base });
          onSaved("transactionSaved");
          onClose();
        } else {
          // The transaction saves FIRST and independently; the attachment
          // resource is POSTed separately after, so a failed upload never rolls
          // back the saved row (T-07-13). Errors keep the dialog open + reported
          // and stay retryable from the row's post-hoc dialog.
          const created = await createTransaction.mutateAsync({ kind: txnKind, ...base });
          onSaved("transactionSaved");
          uploadErrorRef.current = false;
          if (created?.id != null) {
            await uploaderRef.current?.uploadStaged({ type: "transaction", id: created.id });
          }
          if (!uploadErrorRef.current) onClose();
        }
      }
    } catch (err) {
      // The To-picker makes same-account / cross-currency pairs structurally
      // impossible, but stale data can still surface the backend's 400 --
      // map those codes to field-level copy (UI-SPEC §2e), then report.
      const body = (err as { body?: unknown }).body;
      const detail = body ? JSON.stringify(body) : "";
      if (detail.includes("same_account")) {
        setError("to_account", { type: "server", message: t("transactions:accountsMustDiffer") });
      } else if (detail.includes("currency_mismatch")) {
        setError("to_account", { type: "server", message: t("transactions:sameCurrencyHelper") });
      }
      onError(isTransfer ? "transferSaveError" : "transactionSaveError");
    }
  });

  const title = isTransferEdit
    ? t("transactions:editTransferTitle")
    : isEditMode
      ? t("transactions:editTransactionTitle")
      : t("transactions:addTransactionCta");

  return (
    <>
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs" {...dialogProps}>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        {/* DOM order Expense/Income/Transfer -- logical order flips with
            direction automatically (theme.direction), never hardcoded. */}
        <ToggleButtonGroup
          value={kind}
          exclusive
          onChange={handleKindChange}
          fullWidth
          color="primary"
          sx={{ mb: 1, mt: 1 }}
        >
          <ToggleButton value="expense" disabled={isEditMode}>
            {t("transactions:typeExpense")}
          </ToggleButton>
          <ToggleButton value="income" disabled={isEditMode}>
            {t("transactions:typeIncome")}
          </ToggleButton>
          <ToggleButton value="transfer" disabled={isEditMode}>
            {t("transactions:typeTransfer")}
          </ToggleButton>
        </ToggleButtonGroup>

        {kind !== "transfer" && (
          <Controller
            name="account"
            control={control}
            render={({ field }) => (
              <TextField
                {...field}
                select
                label={t("transactions:accountLabel")}
                fullWidth
                margin="normal"
                required
              >
                {accountOptionsFor(watchedAccount).map((a) => (
                  <MenuItem key={a.id} value={a.id}>
                    {accountLabel(a)}
                  </MenuItem>
                ))}
              </TextField>
            )}
          />
        )}

        {kind === "transfer" && (
          <>
            <Controller
              name="from_account"
              control={control}
              render={({ field }) => (
                <TextField
                  {...field}
                  select
                  label={t("transactions:fromAccountLabel")}
                  fullWidth
                  margin="normal"
                  required
                  onChange={(e) => {
                    field.onChange(e);
                    // A new From invalidates the currency-filtered To choice.
                    setValue("to_account", "", { shouldDirty: true });
                  }}
                >
                  {accountOptionsFor(watchedFrom).map((a) => (
                    <MenuItem key={a.id} value={a.id}>
                      {accountLabel(a)}
                    </MenuItem>
                  ))}
                </TextField>
              )}
            />
            <Controller
              name="to_account"
              control={control}
              render={({ field }) => (
                <TextField
                  {...field}
                  select
                  label={t("transactions:toAccountLabel")}
                  fullWidth
                  margin="normal"
                  required
                  disabled={toDisabled}
                  error={!!errors.to_account}
                  helperText={
                    errors.to_account?.message ?? (
                      <>
                        <span>{t("transactions:sameCurrencyHelper")}</span>
                        {fromAccount && toOptions.length === 0 && (
                          <span> {t("transactions:noSameCurrencyAccountHelper")}</span>
                        )}
                      </>
                    )
                  }
                >
                  {toOptions.map((a) => (
                    <MenuItem key={a.id} value={a.id}>
                      {accountLabel(a)}
                    </MenuItem>
                  ))}
                </TextField>
              )}
            />
          </>
        )}

        {kind !== "transfer" && (
          <Controller
            name="category"
            control={control}
            render={({ field }) => (
              <TextField
                {...field}
                select
                label={t("transactions:categoryLabel")}
                fullWidth
                margin="normal"
                required
              >
                {(kind === "income" ? incomeCategories : expenseCategories).map((c) => (
                  <MenuItem key={c.id} value={c.id}>
                    {c.name}
                  </MenuItem>
                ))}
              </TextField>
            )}
          />
        )}

        {kind === "income" && (
          <Controller
            name="income_source"
            control={control}
            render={({ field }) => (
              <TextField
                {...field}
                select
                label={t("transactions:incomeSourceLabel")}
                fullWidth
                margin="normal"
                required
              >
                {sourceOptions.map((s) => (
                  <MenuItem key={s.id} value={s.id}>
                    {sourceLabel(s)}
                  </MenuItem>
                ))}
              </TextField>
            )}
          />
        )}

        <Controller
          name="amount"
          control={control}
          render={({ field }) => (
            <TextField
              {...field}
              onChange={(e) => field.onChange(toEnglishDigits(e.target.value))}
              label={t("transactions:amountLabel")}
              fullWidth
              margin="normal"
              required
              error={showInvalidAmount || showZeroAmount}
              helperText={
                showInvalidAmount
                  ? t("transactions:invalidAmount")
                  : showZeroAmount
                    ? t("transactions:amountMustBePositive")
                    : undefined
              }
              slotProps={{
                htmlInput: { dir: "ltr", inputMode: "decimal" },
                input: currencyCode
                  ? {
                      endAdornment: (
                        <InputAdornment position="end">
                          <bdi>{currencyCode}</bdi>
                        </InputAdornment>
                      ),
                    }
                  : undefined,
              }}
            />
          )}
        />

        <Box sx={{ mt: 2, mb: 1 }}>
          <Typography
            variant="body2"
            component="label"
            htmlFor="transaction-date-input"
            sx={{ display: "block", mb: 0.5 }}
          >
            {t("transactions:dateLabel")}
          </Typography>
          <Controller
            name="date"
            control={control}
            render={({ field }) => (
              // First real react-multi-date-picker consumer (Pattern 6): the
              // picker renders in the USER'S calendar (Jalali w/ Persian
              // digits under persian_fa); the wire date is produced only by
              // dateObjectToApi at submit time -- Gregorian ASCII ISO.
              <DatePicker
                id="transaction-date-input"
                aria-label={t("transactions:dateLabel")}
                calendar={calendar}
                locale={dateLocale}
                value={field.value}
                onChange={(d: DateObject | null) => field.onChange(d)}
                containerStyle={{ width: "100%" }}
                style={{ width: "100%", height: "40px", padding: "8px" }}
              />
            )}
          />
        </Box>

        <Controller
          name="note"
          control={control}
          render={({ field }) => (
            <TextField
              {...field}
              label={t("transactions:noteLabel")}
              fullWidth
              margin="normal"
              slotProps={{ htmlInput: { maxLength: 500 } }}
            />
          )}
        />

        {/* D-08 inline Attachments section (no payload field). Hidden for
            transfers (two rewritten legs). Create -> staged uploader; edit ->
            gallery + immediate uploader for the saved row. */}
        {kind !== "transfer" && (
          <Box sx={{ mt: 3 }}>
            <Typography variant="subtitle2" component="h3" gutterBottom>
              {t("attachments:sectionHeading")}
            </Typography>
            {isEditMode && attachmentTarget ? (
              <Stack spacing={2}>
                <AttachmentGallery target={attachmentTarget} onRequestDelete={setPendingDelete} />
                <AttachmentUploader
                  mode="immediate"
                  target={attachmentTarget}
                  onError={(key) => notifyAttach(t(`attachments:${key}`), "error")}
                />
              </Stack>
            ) : (
              <AttachmentUploader
                ref={uploaderRef}
                mode="staged"
                onError={(key) => {
                  uploadErrorRef.current = true;
                  notifyAttach(t(`attachments:${key}`), "error");
                }}
              />
            )}
          </Box>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{t("accounts:cancelButton")}</Button>
        <Button variant="contained" onClick={onSubmit} disabled={primaryDisabled}>
          {isEditMode ? t("transactions:saveChanges") : t("transactions:addTransactionCta")}
        </Button>
      </DialogActions>
    </Dialog>

      <DeleteAttachmentConfirm
        open={pendingDelete != null}
        attachment={pendingDelete}
        target={attachmentTarget ?? { type: "transaction", id: 0 }}
        onClose={() => setPendingDelete(null)}
        onDeleted={() => {
          setPendingDelete(null);
          notifyAttach(t("attachments:deleteSuccess"), "success");
        }}
        onError={(key) => {
          setPendingDelete(null);
          notifyAttach(t(`attachments:${key}`), "error");
        }}
      />

      {/* Attachment upload/delete feedback (no-reversal for deletes, D-12). */}
      <Snackbar open={attachToast.open} autoHideDuration={5000} onClose={closeAttachToast}>
        <Alert severity={attachToast.severity} onClose={closeAttachToast}>
          {attachToast.message}
        </Alert>
      </Snackbar>
    </>
  );
}
