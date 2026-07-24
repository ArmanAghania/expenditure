import { useEffect } from "react";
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
  Typography,
} from "@mui/material";
import { useTranslation } from "react-i18next";
import { Controller, useForm } from "react-hook-form";
import DatePicker, { DateObject } from "react-multi-date-picker";
import { useUpdateValuation, type Asset } from "../../lib/api/useAssets";
import { useUserSettingsQuery } from "../../lib/api/useUserSettings";
import { CURRENCY_OPTIONS } from "../../lib/currency/currencyOptions";
import { amountPatternFor, formatMoney, type CurrencyCode } from "../../lib/money/formatMoney";
import { toEnglishDigits } from "../../lib/date/persianDigits";
import { dateObjectToApi } from "../../lib/date/apiDate";
import { useCalendarConfig, type CalendarPref } from "../../lib/date/dateAdapter";
import { useLocale } from "../locale/LocaleProvider";
import { useResponsiveDialogProps } from "../../lib/ui/useResponsiveDialogProps";

// UpdateValuationDialog (UI-SPEC §3c, D-11 -- manual assets only). APPENDS a new
// dated ValuationSnapshot via useUpdateValuation (POST /api/assets/{id}/valuations/)
// -- it NEVER edits or overwrites a prior snapshot (the history is an append-only
// audit trail feeding Phase 10; the prior rows stay immutable, T-08-immutable).
// Reuses the Phase-4 amount conventions verbatim: unsigned dir="ltr" digit-
// normalized value validated by amountPatternFor() per the selected currency, and
// a Gregorian-ISO as-of date wired via dateObjectToApi(). Money is a decimal
// STRING throughout -- never coerced to a JS number. The hook invalidates
// ["assets"] on success so the accordion's current value + history refresh.

export type UpdateValuationDialogProps = {
  open: boolean;
  onClose: () => void;
  asset: Asset;
  onUpdated: () => void;
  onError: () => void;
};

type ValuationFormValues = {
  value: string;
  currency: CurrencyCode;
  asOfDate: DateObject | null;
  note: string;
};

export function UpdateValuationDialog({
  open,
  onClose,
  asset,
  onUpdated,
  onError,
}: UpdateValuationDialogProps) {
  const { t } = useTranslation(["assets", "transactions", "accounts", "settings", "common"]);
  const dialogProps = useResponsiveDialogProps();
  const { locale } = useLocale();
  const { data: settings } = useUserSettingsQuery();
  const defaultCurrency = (settings?.default_currency ?? "IRR") as CurrencyCode;
  const calendarPref: CalendarPref =
    settings?.calendar_pref ?? (locale === "fa" ? "jalali" : "gregorian");
  const { calendar, locale: dateLocale } = useCalendarConfig(calendarPref);

  const updateValuation = useUpdateValuation();

  // Default currency = the asset's PRIOR valuation currency (newest snapshot),
  // falling back to the user's default currency then IRR.
  const priorCurrency = (asset.valuations?.[0]?.currency ||
    defaultCurrency ||
    "IRR") as CurrencyCode;

  const {
    control,
    handleSubmit,
    reset,
    watch,
  } = useForm<ValuationFormValues>({
    defaultValues: { value: "", currency: priorCurrency, asOfDate: null, note: "" },
  });

  // (Re-)derive the form each time the dialog opens: today's date (calendar_pref)
  // and the prior valuation currency.
  useEffect(() => {
    if (!open) return;
    reset({
      value: "",
      currency: priorCurrency,
      asOfDate: new DateObject({ calendar, locale: dateLocale }),
      note: "",
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, asset, calendar, dateLocale, reset]);

  const watchedValue = watch("value");
  const watchedCurrency = watch("currency");
  const watchedDate = watch("asOfDate");

  // Unsigned per-currency validity (no sign, no zero) -- string/regex only.
  const trimmed = (watchedValue ?? "").trim();
  const matchesPattern = amountPatternFor(watchedCurrency, "unsigned").test(trimmed);
  const isZero = /^0*(\.0*)?$/.test(trimmed);
  const showInvalid = trimmed.length > 0 && !matchesPattern;
  const showZero = trimmed.length > 0 && matchesPattern && isZero;
  const valueValid = trimmed.length > 0 && matchesPattern && !isZero;

  const requiredValid = valueValid && watchedDate != null;

  const subtitleAmount =
    asset.value != null ? formatMoney(asset.value, defaultCurrency, locale) : "—";

  const onSubmit = handleSubmit(async (values) => {
    try {
      await updateValuation.mutateAsync({
        id: asset.id,
        payload: {
          value: values.value.trim(),
          currency: values.currency,
          as_of_date: values.asOfDate ? dateObjectToApi(values.asOfDate) : "",
          note: values.note,
        },
      });
      onUpdated();
      onClose();
    } catch {
      onError();
    }
  });

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs" {...dialogProps}>
      <DialogTitle>{t("assets:updateValuation")}</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          {t("assets:updateValuationSubtitle", { amount: subtitleAmount })}
        </Typography>

        <Controller
          name="value"
          control={control}
          render={({ field }) => (
            <TextField
              {...field}
              onChange={(e) => field.onChange(toEnglishDigits(e.target.value))}
              label={t("assets:field.value")}
              fullWidth
              margin="normal"
              required
              error={showInvalid || showZero}
              helperText={
                showInvalid
                  ? t("assets:validation.amount")
                  : showZero
                    ? t("assets:validation.valueRequired")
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

        <Typography variant="body2" sx={{ mt: 1 }}>
          {t("assets:field.currency")}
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

        <Box sx={{ mt: 2, mb: 1 }}>
          <Typography
            variant="body2"
            component="label"
            htmlFor="valuation-as-of-date-input"
            sx={{ display: "block", mb: 0.5 }}
          >
            {t("assets:field.asOfDate")}
          </Typography>
          <Controller
            name="asOfDate"
            control={control}
            render={({ field }) => (
              <DatePicker
                id="valuation-as-of-date-input"
                aria-label={t("assets:field.asOfDate")}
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
              label={t("assets:field.note")}
              fullWidth
              margin="normal"
              slotProps={{ htmlInput: { maxLength: 500 } }}
            />
          )}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{t("accounts:cancelButton")}</Button>
        <Button variant="contained" onClick={onSubmit} disabled={!requiredValid}>
          {t("assets:updateValuation")}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
