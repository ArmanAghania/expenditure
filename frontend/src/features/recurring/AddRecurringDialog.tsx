import { useEffect, useState } from "react";
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  InputAdornment,
  MenuItem,
  Select,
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
import { useUserSettingsQuery } from "../../lib/api/useUserSettings";
import {
  useCreateRecurringItem,
  useUpdateRecurringItem,
  type RecurringItem,
  type RecurringKind,
} from "../../lib/api/useRecurring";
import { CURRENCY_OPTIONS } from "../../lib/currency/currencyOptions";
import { amountPatternFor } from "../../lib/money/formatMoney";
import { toEnglishDigits } from "../../lib/date/persianDigits";
import { dateObjectToApi, apiToDateObject } from "../../lib/date/apiDate";
import { useCalendarConfig, type CalendarPref } from "../../lib/date/dateAdapter";
import { useLocale } from "../locale/LocaleProvider";
import { useResponsiveDialogProps } from "../../lib/ui/useResponsiveDialogProps";

// Add/Edit recurring item dialog (UI-SPEC §4c). ONE dialog covers create + edit
// for both kinds (Bill / Installment) and mirrors AddTransactionDialog's field
// conventions: RHF + dirty-gating, currency-aware unsigned amount (dir="ltr",
// Persian-digit normalization), calendar-boundary date picker. Kind drives the
// installment-count field and is LOCKED in edit mode (it fixes the termination
// shape). Category is EXPENSE-only (T-06-28): a recurring bill/installment only
// ever generates an expense transaction. The displayed cadence is simply
// "Monthly" -- the Jalali-stepping basis (D-11) is a server concern. Edits
// affect FUTURE occurrences only; the dialog never implies it rewrites history.

export type AddRecurringDialogProps = {
  open: boolean;
  onClose: () => void;
  editTarget?: RecurringItem | null; // undefined/null = create mode
  onSaved: () => void;
  onError: () => void;
};

type RecurringFormValues = {
  kind: RecurringKind;
  name: string;
  amount: string;
  currency: RecurringItem["currency"];
  linked_account: number | "";
  category: number | "";
  date: DateObject | null;
  installment_count: string;
};

/**
 * Wire amounts are decimal strings at full storage precision ("5000.000").
 * The input shows the UNSIGNED magnitude with trailing fractional zeros
 * trimmed ("5000") so the prefill satisfies the per-currency unsigned pattern
 * (IRR allows 0 decimal places). String operations only -- amounts are never
 * coerced to a JS numeric type (Pitfall 5).
 */
function wireAmountToInput(amount: string): string {
  const unsigned = amount.replace(/^[-+]/, "");
  if (!unsigned.includes(".")) return unsigned;
  return unsigned.replace(/0+$/, "").replace(/\.$/, "");
}

export function AddRecurringDialog({
  open,
  onClose,
  editTarget = null,
  onSaved,
  onError,
}: AddRecurringDialogProps) {
  const { t } = useTranslation(["recurring", "transactions", "accounts", "common"]);
  const dialogProps = useResponsiveDialogProps();
  const { locale } = useLocale();
  const { data: settings } = useUserSettingsQuery();
  const calendarPref: CalendarPref =
    settings?.calendar_pref ?? (locale === "fa" ? "jalali" : "gregorian");
  const { calendar, locale: dateLocale } = useCalendarConfig(calendarPref);

  const { data: accounts = [] } = useAccountsQuery();
  // T-06-28: recurring items only ever generate EXPENSE transactions, so the
  // category picker is filtered to expense categories (server also validates).
  const { data: expenseCategories = [] } = useCategoriesQuery("expense");

  const createItem = useCreateRecurringItem();
  const updateItem = useUpdateRecurringItem();

  const isEditMode = editTarget != null;
  const [kind, setKind] = useState<RecurringKind>("bill");

  const {
    control,
    handleSubmit,
    reset,
    watch,
    formState: { isDirty },
  } = useForm<RecurringFormValues>({
    defaultValues: {
      kind: "bill",
      name: "",
      amount: "",
      currency: "IRR",
      linked_account: "",
      category: "",
      date: null,
      installment_count: "",
    },
  });

  // (Re-)derive the form whenever the dialog opens or its target changes.
  // calendar/dateLocale are memoized per calendarPref so a late settings load
  // re-derives the date prefill in the user's real calendar.
  useEffect(() => {
    if (!open) return;
    if (editTarget) {
      setKind(editTarget.kind);
      reset({
        kind: editTarget.kind,
        name: editTarget.name,
        amount: wireAmountToInput(editTarget.amount),
        currency: editTarget.currency,
        linked_account: editTarget.linked_account,
        category: editTarget.category,
        date: apiToDateObject(editTarget.start_date, calendar, dateLocale),
        installment_count:
          editTarget.installment_count != null ? String(editTarget.installment_count) : "",
      });
    } else {
      setKind("bill");
      reset({
        kind: "bill",
        name: "",
        amount: "",
        currency: "IRR",
        linked_account: "",
        category: "",
        date: new DateObject({ calendar, locale: dateLocale }), // default: today
        installment_count: "",
      });
    }
  }, [open, editTarget, calendar, dateLocale, reset]);

  const watchedName = watch("name");
  const watchedCurrency = watch("currency");
  const watchedAccount = watch("linked_account");
  const watchedCategory = watch("category");
  const watchedAmount = watch("amount");
  const watchedDate = watch("date");
  const watchedCount = watch("installment_count");

  const activeAccounts = accounts.filter((a) => !a.is_archived);
  // Keep a prefilled-but-archived account selectable (labeled) so an item
  // linked to a now-archived account can still be edited.
  const accountOptions = (() => {
    if (isEditMode && typeof watchedAccount === "number") {
      const referenced = accounts.find((a) => a.id === watchedAccount);
      if (referenced?.is_archived && !activeAccounts.some((a) => a.id === referenced.id)) {
        return [...activeAccounts, referenced];
      }
    }
    return activeAccounts;
  })();
  const accountLabel = (a: Account): string =>
    a.is_archived ? `${a.name} (${t("accounts:archivedChip")})` : a.name;

  // Unsigned amount validation against the selected currency's decimal places.
  const trimmedAmount = watchedAmount.trim();
  const matchesPattern = amountPatternFor(watchedCurrency, "unsigned").test(trimmedAmount);
  const isZeroAmount = /^0*(\.0*)?$/.test(trimmedAmount);
  const showInvalidAmount = trimmedAmount.length > 0 && !matchesPattern;
  const showZeroAmount = trimmedAmount.length > 0 && matchesPattern && isZeroAmount;
  const isAmountValid = trimmedAmount.length > 0 && matchesPattern && !isZeroAmount;

  // Installment count is required (a positive integer) ONLY for installments;
  // bills are open-ended and never show the field.
  const isInstallment = kind === "installment";
  const trimmedCount = watchedCount.trim();
  const isCountValid = /^\d+$/.test(trimmedCount) && Number(trimmedCount) > 0;

  const requiredValid =
    watchedName.trim().length > 0 &&
    isAmountValid &&
    watchedAccount !== "" &&
    watchedCategory !== "" &&
    watchedDate != null &&
    (isInstallment ? isCountValid : true);

  const primaryDisabled = isEditMode ? !isDirty || !requiredValid : !requiredValid;

  const handleKindChange = (_: unknown, next: RecurringKind | null) => {
    if (!next || next === kind) return;
    setKind(next);
  };

  const onSubmit = handleSubmit(async (values) => {
    const startDate = values.date ? dateObjectToApi(values.date) : "";
    try {
      if (editTarget) {
        // kind + start_date are immutable after create -- omitted from the patch.
        await updateItem.mutateAsync({
          id: editTarget.id,
          name: values.name.trim(),
          amount: values.amount.trim(),
          currency: values.currency,
          linked_account: values.linked_account as number,
          category: values.category as number,
          installment_count: isInstallment ? Number(trimmedCount) : null,
        });
      } else {
        await createItem.mutateAsync({
          kind: values.kind,
          name: values.name.trim(),
          amount: values.amount.trim(),
          currency: values.currency,
          linked_account: values.linked_account as number,
          category: values.category as number,
          start_date: startDate,
          installment_count: isInstallment ? Number(trimmedCount) : null,
        });
      }
      onSaved();
      onClose();
    } catch {
      onError();
    }
  });

  const title = isEditMode ? t("recurring:editTitle") : t("recurring:addRecurring");

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs" {...dialogProps}>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        {/* Kind drives the installment-count field; locked in edit mode. */}
        <ToggleButtonGroup
          value={kind}
          exclusive
          onChange={handleKindChange}
          fullWidth
          color="primary"
          sx={{ mb: 1, mt: 1 }}
        >
          <ToggleButton value="bill" disabled={isEditMode}>
            {t("recurring:kindToggleBill")}
          </ToggleButton>
          <ToggleButton value="installment" disabled={isEditMode}>
            {t("recurring:kindToggleInstallment")}
          </ToggleButton>
        </ToggleButtonGroup>

        <Controller
          name="name"
          control={control}
          render={({ field }) => (
            <TextField
              {...field}
              label={t("accounts:nameFieldLabel")}
              fullWidth
              margin="normal"
              required
            />
          )}
        />

        <Controller
          name="linked_account"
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
              {accountOptions.map((a) => (
                <MenuItem key={a.id} value={a.id}>
                  {accountLabel(a)}
                </MenuItem>
              ))}
            </TextField>
          )}
        />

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
              {expenseCategories.map((c) => (
                <MenuItem key={c.id} value={c.id}>
                  {c.name}
                </MenuItem>
              ))}
            </TextField>
          )}
        />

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
                input: {
                  endAdornment: (
                    <InputAdornment position="end">
                      <bdi>{watchedCurrency}</bdi>
                    </InputAdornment>
                  ),
                },
              }}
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

        {isInstallment && (
          <Controller
            name="installment_count"
            control={control}
            render={({ field }) => {
              const showError = trimmedCount.length > 0 && !isCountValid;
              return (
                <TextField
                  {...field}
                  onChange={(e) => field.onChange(toEnglishDigits(e.target.value))}
                  label={t("recurring:fieldInstallmentCount")}
                  fullWidth
                  margin="normal"
                  required
                  error={showError}
                  helperText={showError ? t("recurring:validationInstallmentCount") : undefined}
                  slotProps={{ htmlInput: { dir: "ltr", inputMode: "numeric" } }}
                />
              );
            }}
          />
        )}

        <Box sx={{ mt: 2, mb: 1 }}>
          <Typography
            variant="body2"
            component="label"
            htmlFor="recurring-start-date-input"
            sx={{ display: "block", mb: 0.5 }}
          >
            {t("recurring:fieldStartDate")}
          </Typography>
          {/* Cadence is "Monthly" (D-11 stepping is server-side). Start date is
              immutable after create -- disabled in edit mode. */}
          <Controller
            name="date"
            control={control}
            render={({ field }) => (
              <DatePicker
                id="recurring-start-date-input"
                aria-label={t("recurring:fieldStartDate")}
                calendar={calendar}
                locale={dateLocale}
                value={field.value}
                onChange={(d: DateObject | null) => field.onChange(d)}
                disabled={isEditMode}
                containerStyle={{ width: "100%" }}
                style={{ width: "100%", height: "40px", padding: "8px" }}
              />
            )}
          />
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{t("accounts:cancelButton")}</Button>
        <Button variant="contained" onClick={onSubmit} disabled={primaryDisabled}>
          {isEditMode ? t("accounts:saveButton") : t("recurring:addRecurring")}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
