import { useEffect, useMemo, useState } from "react";
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  InputAdornment,
  MenuItem,
  TextField,
  Typography,
} from "@mui/material";
import { useTranslation } from "react-i18next";
import { Controller, useForm } from "react-hook-form";
import DatePicker, { DateObject } from "react-multi-date-picker";
import { useAccountsQuery, type Account } from "../../lib/api/useAccounts";
import { useCategoriesQuery } from "../../lib/api/useCategories";
import {
  useIncomeSourcesQuery,
  useCreateIncomeSource,
  type IncomeSource,
} from "../../lib/api/useIncomeSources";
import { useUserSettingsQuery } from "../../lib/api/useUserSettings";
import { useCashCheque, type Cheque } from "../../lib/api/useCheques";
import { usePayOccurrence, type Occurrence, type RecurringItem } from "../../lib/api/useRecurring";
import { amountPatternFor } from "../../lib/money/formatMoney";
import { toEnglishDigits } from "../../lib/date/persianDigits";
import { dateObjectToApi, apiToDateObject } from "../../lib/date/apiDate";
import { useCalendarConfig, type CalendarPref } from "../../lib/date/dateAdapter";
import { useLocale } from "../locale/LocaleProvider";
import { useResponsiveDialogProps } from "../../lib/ui/useResponsiveDialogProps";

// D-02 / D-12: the shared mark-cashed / mark-paid confirmation dialog. It
// REUSES AddTransactionDialog's field conventions (RHF, currency-aware unsigned
// amount with dir="ltr", Persian-digit normalization, calendar-boundary date
// picker) but is a DISTINCT component: it POSTs the user-confirmed payload to
// the TRANSITION endpoint (useCashCheque -> /api/cheques/{id}/cash/,
// usePayOccurrence -> /api/occurrences/{id}/pay/) so the backend creates the
// ledger Transaction + advances the FSM/occurrence + links them atomically
// (D-01). It NEVER POSTs directly to the transactions collection endpoint --
// doing so would open the two-request race the transition endpoint exists to
// prevent (T-06-22).

export type MarkCashedPaidSource =
  | { type: "cheque"; cheque: Cheque }
  | { type: "occurrence"; occurrence: Occurrence; item: RecurringItem };

export type MarkCashedPaidDialogProps = {
  open: boolean;
  onClose: () => void;
  source: MarkCashedPaidSource;
  // Fired on a successful record so the caller can toast + refetch. The
  // sourceType lets the caller pick the right success copy.
  onRecorded: (sourceType: "cheque" | "occurrence") => void;
  // "invalidTransition" -> the 409 "status already changed. Refreshing…" path
  // (the caller refetches the list); "recordError" -> the generic failure.
  onError: (message: "invalidTransition" | "recordError") => void;
};

type ConfirmFormValues = {
  account: number | "";
  category: number | "";
  income_source: number | "";
  amount: string;
  date: DateObject | null;
  note: string;
};

// Sentinel Select value for the D-12 inline "Create '{{payer}}'" affordance.
const CREATE_INCOME_SOURCE = "__create_income_source__";

/**
 * Wire amounts are decimal strings at full storage precision ("5000.000").
 * The amount input shows the UNSIGNED magnitude with trailing fractional zeros
 * trimmed ("5000") so the prefill satisfies the per-currency unsigned pattern
 * (IRR allows 0 decimal places). String operations only -- amounts are never
 * coerced to a JS numeric type (Pitfall 5).
 */
function wireAmountToInput(amount: string): string {
  const unsigned = amount.replace(/^[-+]/, "");
  if (!unsigned.includes(".")) return unsigned;
  return unsigned.replace(/0+$/, "").replace(/\.$/, "");
}

export function MarkCashedPaidDialog({
  open,
  onClose,
  source,
  onRecorded,
  onError,
}: MarkCashedPaidDialogProps) {
  const { t } = useTranslation(["cheques", "recurring", "transactions", "accounts", "common"]);
  const dialogProps = useResponsiveDialogProps();
  const { locale } = useLocale();
  const { data: settings } = useUserSettingsQuery();
  const calendarPref: CalendarPref =
    settings?.calendar_pref ?? (locale === "fa" ? "jalali" : "gregorian");
  const { calendar, locale: dateLocale } = useCalendarConfig(calendarPref);

  const { data: accounts = [] } = useAccountsQuery();
  const { data: expenseCategories = [] } = useCategoriesQuery("expense");
  const { data: incomeCategories = [] } = useCategoriesQuery("income");
  const { data: incomeSources = [] } = useIncomeSourcesQuery();
  const createIncomeSource = useCreateIncomeSource();

  const cashCheque = useCashCheque();
  const payOccurrence = usePayOccurrence();

  // --- Source-derived facts (currency, direction, prefills) -----------------
  const isCheque = source.type === "cheque";
  const isReceived = isCheque && source.cheque.direction === "received";
  const currencyCode = isCheque ? source.cheque.currency : source.item.currency;
  const payerName = isCheque ? source.cheque.counterparty : "";

  // Received cheque = income (D-12: collects an income source); everything else
  // (issued cheque, occurrence) is an expense.
  const categories = isReceived ? incomeCategories : expenseCategories;

  // Locally-created income sources are merged in immediately so a just-created
  // payer is selectable + displayed before the invalidated query refetches.
  const [createdSources, setCreatedSources] = useState<IncomeSource[]>([]);
  const allSources = useMemo(() => {
    const byId = new Map<number, IncomeSource>();
    for (const s of [...incomeSources, ...createdSources]) byId.set(s.id, s);
    return [...byId.values()];
  }, [incomeSources, createdSources]);
  const activeSources = allSources.filter((s) => !s.is_archived);
  const payerMatch = payerName
    ? activeSources.find((s) => s.name.trim().toLowerCase() === payerName.trim().toLowerCase())
    : undefined;

  const {
    control,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<ConfirmFormValues>({
    defaultValues: { account: "", category: "", income_source: "", amount: "", date: null, note: "" },
  });

  // (Re-)derive the prefilled form whenever the dialog opens or the source
  // changes. calendar/dateLocale are memoized per calendarPref so a late
  // settings load re-derives the date prefill in the user's real calendar.
  useEffect(() => {
    if (!open) return;
    if (source.type === "cheque") {
      const { cheque } = source;
      const received = cheque.direction === "received";
      const match =
        received && cheque.counterparty
          ? activeSources.find(
              (s) =>
                s.name.trim().toLowerCase() === cheque.counterparty.trim().toLowerCase(),
            )
          : undefined;
      reset({
        account: cheque.linked_account ?? "",
        category: "", // cheques carry no category -- user selects
        income_source: received ? (match?.id ?? "") : "",
        amount: wireAmountToInput(cheque.amount),
        date: apiToDateObject(cheque.due_date, calendar, dateLocale),
        note: "",
      });
    } else {
      const { occurrence, item } = source;
      reset({
        account: item.linked_account, // D-02 prefill: the item's linked account (editable)
        category: item.category, // prefilled from the item, editable
        income_source: "",
        amount: wireAmountToInput(occurrence.expected_amount),
        date: apiToDateObject(occurrence.due_date, calendar, dateLocale),
        note: "",
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, source, calendar, dateLocale, reset]);

  const watchedAccount = watch("account");
  const watchedCategory = watch("category");
  const watchedSource = watch("income_source");
  const watchedAmount = watch("amount");
  const watchedDate = watch("date");

  const accountById = (id: number | ""): Account | undefined =>
    typeof id === "number" ? accounts.find((a) => a.id === id) : undefined;

  // CR-02: only accounts in the cheque/item currency are selectable -- a
  // Transaction is denominated by its account (no own currency field), so
  // cashing/paying into a mismatched-currency account would book the magnitude
  // in the wrong currency and silently corrupt that balance (the server also
  // rejects the mismatch authoritatively).
  const currencyAccounts = accounts.filter((a) => a.currency === currencyCode);
  const activeAccounts = currencyAccounts.filter((a) => !a.is_archived);
  // Keep a prefilled-but-archived account selectable (labeled) so a cheque
  // linked to an archived account can still be confirmed -- but only when it
  // matches the currency (an off-currency prefill would just 400 on submit).
  const accountOptions = (() => {
    const referenced = accountById(watchedAccount);
    if (
      referenced?.is_archived &&
      referenced.currency === currencyCode &&
      !activeAccounts.some((a) => a.id === referenced.id)
    ) {
      return [...activeAccounts, referenced];
    }
    return activeAccounts;
  })();
  const accountLabel = (a: Account): string =>
    a.is_archived ? `${a.name} (${t("accounts:archivedChip")})` : a.name;

  // Unsigned amount validation against the source currency's decimal places.
  const trimmedAmount = watchedAmount.trim();
  const matchesPattern = amountPatternFor(currencyCode, "unsigned").test(trimmedAmount);
  const isZeroAmount = /^0*(\.0*)?$/.test(trimmedAmount);
  const showInvalidAmount = trimmedAmount.length > 0 && !matchesPattern;
  const showZeroAmount = trimmedAmount.length > 0 && matchesPattern && isZeroAmount;
  const isAmountValid = trimmedAmount.length > 0 && matchesPattern && !isZeroAmount;

  const requiredValid =
    watchedAccount !== "" &&
    watchedCategory !== "" &&
    isAmountValid &&
    watchedDate != null &&
    (isReceived ? watchedSource !== "" : true);

  const title = isCheque ? t("cheques:confirm.titleCashed") : t("cheques:confirm.titlePayment");
  const primaryLabel = isReceived
    ? t("cheques:confirm.primaryDeposit")
    : t("cheques:confirm.primaryPayment");
  const subtitleName = isCheque ? source.cheque.counterparty : source.item.name;
  const subtitleDue = watchedDate ? watchedDate.format("YYYY/MM/DD") : "";

  const handleIncomeSourceChange = async (value: string | number) => {
    if (value === CREATE_INCOME_SOURCE) {
      // D-12 inline create: create the payer as an IncomeSource, then select it.
      try {
        const created = await createIncomeSource.mutateAsync({ name: payerName });
        setCreatedSources((prev) => [...prev, created]);
        setValue("income_source", created.id, { shouldValidate: true, shouldDirty: true });
      } catch {
        onError("recordError");
      }
      return;
    }
    setValue("income_source", value as number, { shouldValidate: true, shouldDirty: true });
  };

  const onSubmit = handleSubmit(async (values) => {
    const date = values.date ? dateObjectToApi(values.date) : "";
    const base = {
      account: values.account as number,
      category: values.category as number,
      amount: values.amount.trim(),
      date,
      note: values.note,
    };
    try {
      if (source.type === "cheque") {
        await cashCheque.mutateAsync({
          id: source.cheque.id,
          payload: isReceived
            ? { ...base, income_source: values.income_source as number }
            : base,
        });
        onRecorded("cheque");
      } else {
        await payOccurrence.mutateAsync({ id: source.occurrence.id, payload: base });
        onRecorded("occurrence");
      }
      onClose();
    } catch (err) {
      // A 409 (or 400) invalid_transition means the item was already
      // cashed/paid elsewhere -- surface the refetch copy and close so the
      // caller re-syncs the list (T-06-24). Anything else is a generic error
      // and keeps the dialog open for a retry.
      const status = (err as { status?: number }).status;
      const detail = (err as { body?: { detail?: string } }).body?.detail;
      if (status === 409 || detail === "invalid_transition") {
        onError("invalidTransition");
        onClose();
      } else {
        onError("recordError");
      }
    }
  });

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs" {...dialogProps}>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          {subtitleDue ? `${subtitleName} · ${subtitleDue}` : subtitleName}
        </Typography>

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
              {categories.map((c) => (
                <MenuItem key={c.id} value={c.id}>
                  {c.name}
                </MenuItem>
              ))}
            </TextField>
          )}
        />

        {isReceived && (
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
                onChange={(e) => handleIncomeSourceChange(e.target.value)}
              >
                {activeSources.map((s) => (
                  <MenuItem key={s.id} value={s.id}>
                    {s.name}
                  </MenuItem>
                ))}
                {payerName && !payerMatch && (
                  <MenuItem value={CREATE_INCOME_SOURCE}>
                    {t("cheques:confirm.createIncomeSource", { payer: payerName })}
                  </MenuItem>
                )}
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
                input: {
                  endAdornment: (
                    <InputAdornment position="end">
                      <bdi>{currencyCode}</bdi>
                    </InputAdornment>
                  ),
                },
              }}
            />
          )}
        />

        <Box sx={{ mt: 2, mb: 1 }}>
          <Typography
            variant="body2"
            component="label"
            htmlFor="confirm-date-input"
            sx={{ display: "block", mb: 0.5 }}
          >
            {t("transactions:dateLabel")}
          </Typography>
          <Controller
            name="date"
            control={control}
            render={({ field }) => (
              <DatePicker
                id="confirm-date-input"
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
              error={!!errors.note}
              slotProps={{ htmlInput: { maxLength: 500 } }}
            />
          )}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{t("accounts:cancelButton")}</Button>
        <Button variant="contained" onClick={onSubmit} disabled={!requiredValid}>
          {primaryLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
