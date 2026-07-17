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
import {
  useCreateAsset,
  useUpdateAsset,
  type Asset,
  type AssetCreatePayload,
} from "../../lib/api/useAssets";
import { useUserSettingsQuery } from "../../lib/api/useUserSettings";
import { CURRENCY_OPTIONS } from "../../lib/currency/currencyOptions";
import { amountPatternFor, type CurrencyCode } from "../../lib/money/formatMoney";
import { toEnglishDigits } from "../../lib/date/persianDigits";
import { dateObjectToApi } from "../../lib/date/apiDate";
import { useCalendarConfig, type CalendarPref } from "../../lib/date/dateAdapter";
import { useLocale } from "../locale/LocaleProvider";

// AddAssetDialog (UI-SPEC §3a/§3b) -- ONE type-adaptive add/edit dialog reusing
// the Phase-4 AddTransactionDialog conventions verbatim: a ToggleButtonGroup
// kind selector (Currency / Real estate / Vehicle / Other, default Currency)
// whose visible fields adapt, per-currency dir="ltr" digit-normalized amount
// validation via amountPatternFor(), and a Gregorian-ISO as-of date wire via
// dateObjectToApi(). The kind toggle is DISABLED in edit (§3b -- kind drives the
// currency-vs-manual model). A manual asset's value is NEVER edited here; it is
// appended via Update-valuation (08-07, D-11), so edit-manual shows identity
// fields only. Every mutation invalidates ["assets"] via the hook onSuccess.

// The four toggle segments map to (kind, subtype). Currency held IRR-in-IRR is
// degenerate, so the held-currency Select excludes the base (IRR).
type KindChoice = "currency" | "real_estate" | "vehicle" | "other";
const KIND_SEGMENTS: KindChoice[] = ["currency", "real_estate", "vehicle", "other"];
const HELD_CURRENCY_OPTIONS = CURRENCY_OPTIONS.filter((o) => o.code !== "IRR");

export type AddAssetDialogProps = {
  open: boolean;
  onClose: () => void;
  asset?: Asset | null; // present => edit mode
  onSaved: () => void;
  onError: () => void;
};

type AssetFormValues = {
  name: string;
  symbol: CurrencyCode; // held foreign currency (currency kind)
  quantity: string;
  costBasis: string;
  costCurrency: CurrencyCode;
  value: string; // manual initial valuation
  valuationCurrency: CurrencyCode;
  asOfDate: DateObject | null;
  note: string;
};

const EMPTY_FORM: Omit<AssetFormValues, "asOfDate"> & { asOfDate: DateObject | null } = {
  name: "",
  symbol: "USD",
  quantity: "",
  costBasis: "",
  costCurrency: "IRR",
  value: "",
  valuationCurrency: "IRR",
  asOfDate: null,
  note: "",
};

/** Wire amount ("5000.000") -> unsigned input magnitude with trailing zeros
 *  trimmed, satisfying the per-currency unsigned pattern. String-only. */
function wireAmountToInput(amount: string | null): string {
  if (!amount) return "";
  const unsigned = amount.replace(/^[-+]/, "");
  if (!unsigned.includes(".")) return unsigned;
  return unsigned.replace(/0+$/, "").replace(/\.$/, "");
}

const subtypeToChoice = (asset: Asset): KindChoice =>
  asset.kind === "currency"
    ? "currency"
    : asset.subtype === "real_estate"
      ? "real_estate"
      : asset.subtype === "vehicle"
        ? "vehicle"
        : "other";

export function AddAssetDialog({
  open,
  onClose,
  asset = null,
  onSaved,
  onError,
}: AddAssetDialogProps) {
  const { t } = useTranslation(["assets", "transactions", "accounts", "settings", "common"]);
  const { locale } = useLocale();
  const { data: settings } = useUserSettingsQuery();
  const calendarPref: CalendarPref =
    settings?.calendar_pref ?? (locale === "fa" ? "jalali" : "gregorian");
  const { calendar, locale: dateLocale } = useCalendarConfig(calendarPref);

  const createAsset = useCreateAsset();
  const updateAsset = useUpdateAsset();

  const isEditMode = asset != null;
  const [kindChoice, setKindChoice] = useState<KindChoice>("currency");
  const isCurrency = kindChoice === "currency";

  const {
    control,
    handleSubmit,
    reset,
    watch,
    formState: { isDirty, errors },
  } = useForm<AssetFormValues>({ defaultValues: { ...EMPTY_FORM } });

  // (Re-)derive the form whenever the dialog opens or the target changes.
  useEffect(() => {
    if (!open) return;
    if (asset) {
      setKindChoice(subtypeToChoice(asset));
      reset({
        ...EMPTY_FORM,
        name: asset.name ?? "",
        symbol: (asset.symbol || "USD") as CurrencyCode,
        quantity: wireAmountToInput(asset.quantity),
        costBasis: wireAmountToInput(asset.cost_basis),
        costCurrency: (asset.cost_currency || "IRR") as CurrencyCode,
      });
    } else {
      setKindChoice("currency");
      reset({
        ...EMPTY_FORM,
        asOfDate: new DateObject({ calendar, locale: dateLocale }), // default: today
      });
    }
  }, [open, asset, calendar, dateLocale, reset]);

  const watchedName = watch("name");
  const watchedSymbol = watch("symbol");
  const watchedQuantity = watch("quantity");
  const watchedValue = watch("value");
  const watchedValuationCurrency = watch("valuationCurrency");
  const watchedDate = watch("asOfDate");

  // Unsigned amount validity for the currently-relevant amount field.
  const amountState = (raw: string, currency: CurrencyCode) => {
    const trimmed = (raw ?? "").trim();
    const matches = amountPatternFor(currency, "unsigned").test(trimmed);
    const isZero = /^0*(\.0*)?$/.test(trimmed);
    return {
      showInvalid: trimmed.length > 0 && !matches,
      showZero: trimmed.length > 0 && matches && isZero,
      valid: trimmed.length > 0 && matches && !isZero,
    };
  };
  const quantityState = amountState(watchedQuantity, watchedSymbol);
  const valueState = amountState(watchedValue, watchedValuationCurrency);
  const nameValid = watchedName.trim().length > 0;

  const requiredValid = isCurrency
    ? quantityState.valid
    : isEditMode
      ? nameValid // edit-manual: identity only (value appended via Update-valuation)
      : nameValid && valueState.valid && watchedDate != null;

  const primaryDisabled = isEditMode ? !isDirty || !requiredValid : !requiredValid;

  const onSubmit = handleSubmit(async (values) => {
    try {
      const trimmedCost = values.costBasis.trim();
      if (isCurrency) {
        const base = {
          name: values.name.trim(),
          symbol: values.symbol,
          quantity: values.quantity.trim(),
          cost_basis: trimmedCost ? trimmedCost : null,
          cost_currency: trimmedCost ? values.costCurrency : undefined,
        };
        if (isEditMode && asset) {
          await updateAsset.mutateAsync({ id: asset.id, ...base });
        } else {
          await createAsset.mutateAsync({ kind: "currency", ...base } as AssetCreatePayload);
        }
      } else {
        // Manual: identity in edit; a create seeds the first append-only
        // ValuationSnapshot via the 08-04 write-only initial_* keys (D-11).
        if (isEditMode && asset) {
          await updateAsset.mutateAsync({ id: asset.id, name: values.name.trim() });
        } else {
          await createAsset.mutateAsync({
            kind: "manual",
            subtype: kindChoice,
            name: values.name.trim(),
            initial_value: values.value.trim(),
            initial_currency: values.valuationCurrency,
            initial_as_of_date: values.asOfDate ? dateObjectToApi(values.asOfDate) : "",
            initial_note: values.note,
          });
        }
      }
      onSaved();
      onClose();
    } catch {
      onError();
    }
  });

  const amountAdornment = (code: string) => ({
    endAdornment: (
      <InputAdornment position="end">
        <bdi>{code}</bdi>
      </InputAdornment>
    ),
  });

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>{isEditMode ? t("assets:editAsset") : t("assets:addAsset")}</DialogTitle>
      <DialogContent>
        {/* DOM order Currency/Real estate/Vehicle/Other -- logical order flips
            with theme.direction, never hardcoded. Kind is LOCKED in edit (§3b). */}
        <ToggleButtonGroup
          value={kindChoice}
          exclusive
          onChange={(_, next: KindChoice | null) => {
            if (next) setKindChoice(next);
          }}
          fullWidth
          color="primary"
          sx={{ mb: 1, mt: 1 }}
        >
          {KIND_SEGMENTS.map((seg) => (
            <ToggleButton key={seg} value={seg} disabled={isEditMode}>
              {seg === "currency"
                ? t("assets:kind.currency")
                : seg === "real_estate"
                  ? t("assets:kind.realEstate")
                  : seg === "vehicle"
                    ? t("assets:kind.vehicle")
                    : t("assets:kind.other")}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>

        {/* Name -- required for manual, optional label for currency. */}
        <Controller
          name="name"
          control={control}
          render={({ field }) => (
            <TextField
              {...field}
              label={t("assets:field.name")}
              fullWidth
              margin="normal"
              required={!isCurrency}
              error={!isCurrency && !!errors.name}
              helperText={
                !isCurrency && watchedName.trim().length === 0
                  ? t("assets:validation.nameRequired")
                  : undefined
              }
            />
          )}
        />

        {isCurrency && (
          <>
            <Typography variant="body2" sx={{ mt: 2 }}>
              {t("assets:field.currency")}
            </Typography>
            <Controller
              name="symbol"
              control={control}
              render={({ field }) => (
                <Select {...field} fullWidth>
                  {HELD_CURRENCY_OPTIONS.map((opt) => (
                    <MenuItem key={opt.code} value={opt.code}>
                      {t(opt.labelKey)}
                    </MenuItem>
                  ))}
                </Select>
              )}
            />

            <Controller
              name="quantity"
              control={control}
              render={({ field }) => (
                <TextField
                  {...field}
                  onChange={(e) => field.onChange(toEnglishDigits(e.target.value))}
                  label={t("assets:field.quantity")}
                  fullWidth
                  margin="normal"
                  required
                  error={quantityState.showInvalid || quantityState.showZero}
                  helperText={
                    quantityState.showInvalid
                      ? t("assets:validation.amount")
                      : quantityState.showZero
                        ? t("assets:validation.quantityRequired")
                        : undefined
                  }
                  slotProps={{
                    htmlInput: { dir: "ltr", inputMode: "decimal" },
                    input: amountAdornment(watchedSymbol),
                  }}
                />
              )}
            />

            {/* Optional cost basis -> drives gain/loss; omit for no delta. */}
            <Controller
              name="costBasis"
              control={control}
              render={({ field }) => (
                <TextField
                  {...field}
                  onChange={(e) => field.onChange(toEnglishDigits(e.target.value))}
                  label={t("assets:field.costBasis")}
                  fullWidth
                  margin="normal"
                  slotProps={{
                    htmlInput: { dir: "ltr", inputMode: "decimal" },
                    input: amountAdornment(watch("costCurrency")),
                  }}
                />
              )}
            />
            <Typography variant="body2" sx={{ mt: 1 }}>
              {t("assets:field.costCurrency")}
            </Typography>
            <Controller
              name="costCurrency"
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
          </>
        )}

        {/* Manual initial valuation -- create only (value is appended via
            Update-valuation in edit, D-11 / §3b). */}
        {!isCurrency && !isEditMode && (
          <>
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
                  error={valueState.showInvalid || valueState.showZero}
                  helperText={
                    valueState.showInvalid
                      ? t("assets:validation.amount")
                      : valueState.showZero
                        ? t("assets:validation.valueRequired")
                        : undefined
                  }
                  slotProps={{
                    htmlInput: { dir: "ltr", inputMode: "decimal" },
                    input: amountAdornment(watchedValuationCurrency),
                  }}
                />
              )}
            />
            <Typography variant="body2" sx={{ mt: 1 }}>
              {t("assets:field.currency")}
            </Typography>
            <Controller
              name="valuationCurrency"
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
                htmlFor="asset-as-of-date-input"
                sx={{ display: "block", mb: 0.5 }}
              >
                {t("assets:field.asOfDate")}
              </Typography>
              <Controller
                name="asOfDate"
                control={control}
                render={({ field }) => (
                  <DatePicker
                    id="asset-as-of-date-input"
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
          </>
        )}

        {/* Note -- shared, carries over on a kind switch. */}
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
        <Button variant="contained" onClick={onSubmit} disabled={primaryDisabled}>
          {isEditMode ? t("transactions:saveChanges") : t("assets:addAsset")}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
