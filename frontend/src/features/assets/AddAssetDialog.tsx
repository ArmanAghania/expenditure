import { useEffect, useRef, useState } from "react";
import {
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  InputAdornment,
  InputLabel,
  ListSubheader,
  MenuItem,
  Select,
  TextField,
  Typography,
} from "@mui/material";
import CheckCircleOutlined from "@mui/icons-material/CheckCircleOutlined";
import { useTranslation } from "react-i18next";
import { Controller, useForm } from "react-hook-form";
import DatePicker, { DateObject } from "react-multi-date-picker";
import {
  useCreateAsset,
  useResolveTicker,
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
import { useResponsiveDialogProps } from "../../lib/ui/useResponsiveDialogProps";

// AddAssetDialog (UI-SPEC §2/§3a/§3b) -- ONE type-adaptive add/edit dialog. The
// kind selector is a GROUPED Select (Live-priced: Currency/Gold/Crypto/Stocks ·
// Manual: Real estate/Vehicle/Other) -- Phase 9 promoted it from the Phase-8
// 4-segment toggle group since seven kinds don't fit as toggles in a
// maxWidth="xs" dialog (UI-SPEC §2a). Selecting a kind swaps the field set; the
// selector is DISABLED in edit (kind is immutable, §3b). Live-priced kinds share
// the quantity + optional-cost-basis pattern; gold/crypto/tse quantities are
// natural units (grams/coins/coin-amount/shares) with a UNIT/SYMBOL adornment,
// NOT a currency code, and use a plain unsigned-decimal (up to 8 dp) validity so
// a crypto amount is never clamped by a currency pattern. Manual assets carry an
// append-only valuation history (value appended via Update-valuation, D-11), so
// edit-manual shows identity only. Every mutation invalidates ["assets"].

// The seven kinds map to (kind, subtype): live-priced kinds carry subtype "".
type KindChoice =
  | "currency"
  | "gold"
  | "crypto"
  | "tse"
  | "real_estate"
  | "vehicle"
  | "other";
const HELD_CURRENCY_OPTIONS = CURRENCY_OPTIONS.filter((o) => o.code !== "IRR");

// Curated gold instruments + crypto coins -- MIRROR the backend source of truth
// (apps/assets/instruments.py GOLD_INSTRUMENTS / CRYPTO_COINS). The value is the
// catalog `symbol` posted as Asset.symbol; the i18n suffix localizes the option
// label; the unit drives the quantity adornment (gram vs coin).
const GOLD_OPTIONS: { value: string; i18n: string; unit: "gram" | "coin" }[] = [
  { value: "gold18k", i18n: "gold18k", unit: "gram" },
  { value: "coin_emami", i18n: "coinEmami", unit: "coin" },
  { value: "coin_bahar", i18n: "coinBahar", unit: "coin" },
  { value: "coin_half", i18n: "coinHalf", unit: "coin" },
  { value: "coin_quarter", i18n: "coinQuarter", unit: "coin" },
];
const CRYPTO_OPTIONS: { value: string; i18n: string }[] = [
  { value: "BTC", i18n: "btc" },
  { value: "ETH", i18n: "eth" },
  { value: "USDT", i18n: "usdt" },
];

export type AddAssetDialogProps = {
  open: boolean;
  onClose: () => void;
  asset?: Asset | null; // present => edit mode
  onSaved: () => void;
  onError: () => void;
};

// The بورس ticker-resolve affordance (UI-SPEC §2d) drives useResolveTicker
// against the LOCAL resolve endpoint; the primary action is gated on a
// resolved-valid state so a stale/unresolved ticker can never create an
// insCode-less tse holding (T-09-resolve).
type ResolveState =
  | { status: "idle" }
  | { status: "checking" }
  | { status: "valid"; insCode: string; name: string }
  | { status: "notFound" };

type AssetFormValues = {
  name: string;
  symbol: CurrencyCode; // held foreign currency (currency kind)
  goldInstrument: string; // catalog symbol (gold kind)
  coin: string; // catalog symbol (crypto kind)
  ticker: string; // Persian بورس ticker (tse kind)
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
  goldInstrument: "gold18k",
  coin: "BTC",
  ticker: "",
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

// Plain unsigned-decimal validity (up to 8 fractional digits) for gold/crypto/
// tse quantities -- NOT a currency pattern (T-09-precision: a crypto 8-dp amount
// must never be clamped by a 2-dp currency rule). String-only, no Number().
const PLAIN_QTY_PATTERN = /^\d{1,18}(\.\d{1,8})?$/;
function plainAmountState(raw: string) {
  const trimmed = (raw ?? "").trim();
  const matches = PLAIN_QTY_PATTERN.test(trimmed);
  const isZero = /^0*(\.0*)?$/.test(trimmed);
  return {
    showInvalid: trimmed.length > 0 && !matches,
    showZero: trimmed.length > 0 && matches && isZero,
    valid: trimmed.length > 0 && matches && !isZero,
  };
}

const subtypeToChoice = (asset: Asset): KindChoice => {
  if (asset.kind === "currency") return "currency";
  if (asset.kind === "gold") return "gold";
  if (asset.kind === "crypto") return "crypto";
  if (asset.kind === "tse") return "tse";
  return asset.subtype === "real_estate"
    ? "real_estate"
    : asset.subtype === "vehicle"
      ? "vehicle"
      : "other";
};

export function AddAssetDialog({
  open,
  onClose,
  asset = null,
  onSaved,
  onError,
}: AddAssetDialogProps) {
  const { t } = useTranslation(["assets", "transactions", "accounts", "settings", "common"]);
  const dialogProps = useResponsiveDialogProps();
  const { locale } = useLocale();
  const { data: settings } = useUserSettingsQuery();
  const calendarPref: CalendarPref =
    settings?.calendar_pref ?? (locale === "fa" ? "jalali" : "gregorian");
  const { calendar, locale: dateLocale } = useCalendarConfig(calendarPref);

  const createAsset = useCreateAsset();
  const updateAsset = useUpdateAsset();
  const resolveTicker = useResolveTicker();

  const isEditMode = asset != null;
  const [kindChoice, setKindChoice] = useState<KindChoice>("currency");
  // The بورس resolve affordance state (idle -> checking -> valid | notFound).
  const [resolveState, setResolveState] = useState<ResolveState>({ status: "idle" });
  // The exact ticker string that produced the current resolved-valid insCode --
  // lets the debounced effect skip a re-resolve for an unchanged (or edit-seeded)
  // ticker so an edit doesn't fire a needless request-path resolve.
  const lastResolvedQuery = useRef<string | null>(null);
  const isCurrency = kindChoice === "currency";
  const isGold = kindChoice === "gold";
  const isCrypto = kindChoice === "crypto";
  const isTse = kindChoice === "tse";
  const isManual = !isCurrency && !isGold && !isCrypto && !isTse;
  const isLivePriced = isCurrency || isGold || isCrypto || isTse;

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
      const tickerText = asset.kind === "tse" ? asset.name ?? "" : "";
      reset({
        ...EMPTY_FORM,
        name: asset.name ?? "",
        symbol: (asset.kind === "currency" ? asset.symbol || "USD" : "USD") as CurrencyCode,
        goldInstrument: asset.kind === "gold" ? asset.symbol || "gold18k" : "gold18k",
        coin: asset.kind === "crypto" ? asset.symbol || "BTC" : "BTC",
        ticker: tickerText,
        quantity: wireAmountToInput(asset.quantity),
        costBasis: wireAmountToInput(asset.cost_basis),
        costCurrency: (asset.cost_currency || "IRR") as CurrencyCode,
      });
      // A tse holding already carries a resolved insCode + company name -- seed
      // the affordance to valid so an edit doesn't re-resolve (or block submit).
      if (asset.kind === "tse" && asset.symbol) {
        lastResolvedQuery.current = tickerText.trim();
        setResolveState({
          status: "valid",
          insCode: asset.symbol,
          name: asset.resolved_name || asset.display_name || asset.name || tickerText,
        });
      } else {
        lastResolvedQuery.current = null;
        setResolveState({ status: "idle" });
      }
    } else {
      setKindChoice("currency");
      lastResolvedQuery.current = null;
      setResolveState({ status: "idle" });
      reset({
        ...EMPTY_FORM,
        asOfDate: new DateObject({ calendar, locale: dateLocale }), // default: today
      });
    }
  }, [open, asset, calendar, dateLocale, reset]);

  const watchedName = watch("name");
  const watchedSymbol = watch("symbol");
  const watchedGoldInstrument = watch("goldInstrument");
  const watchedCoin = watch("coin");
  const watchedTicker = watch("ticker");
  const watchedQuantity = watch("quantity");

  // Debounced بورس ticker resolve (UI-SPEC §2d): on a changed ticker, resolve it
  // against the LOCAL endpoint (useResolveTicker) -> checking -> valid | notFound.
  // A blank ticker resets to idle; an unchanged (or edit-seeded) ticker is a no-op.
  useEffect(() => {
    if (!isTse) return;
    const q = (watchedTicker ?? "").trim();
    if (q.length === 0) {
      setResolveState({ status: "idle" });
      return;
    }
    if (q === lastResolvedQuery.current) return; // already resolved / edit-seeded
    setResolveState({ status: "checking" });
    const handle = setTimeout(() => {
      resolveTicker
        .mutateAsync(q)
        .then((res) => {
          lastResolvedQuery.current = q;
          setResolveState({ status: "valid", insCode: res.ins_code, name: res.name });
        })
        .catch(() => {
          lastResolvedQuery.current = null;
          setResolveState({ status: "notFound" });
        });
    }, 400);
    return () => clearTimeout(handle);
    // resolveTicker identity churns each render; intentionally excluded so the
    // resolve fires only on a real ticker/kind change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watchedTicker, isTse]);
  const watchedValue = watch("value");
  const watchedValuationCurrency = watch("valuationCurrency");
  const watchedDate = watch("asOfDate");

  // Unsigned amount validity for a currency amount field (per-currency pattern).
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
  // Currency quantity uses the per-currency pattern; gold/crypto/tse quantities
  // use the plain up-to-8-dp validity (natural units, never a currency clamp).
  const quantityState = isCurrency
    ? amountState(watchedQuantity, watchedSymbol)
    : plainAmountState(watchedQuantity);
  const valueState = amountState(watchedValue, watchedValuationCurrency);
  const nameValid = watchedName.trim().length > 0;

  // The selected gold instrument's unit token drives the quantity adornment
  // (g / «گرم» for gram-gold, coin / «عدد» for coins) -- NOT a currency code.
  const goldUnit = GOLD_OPTIONS.find((o) => o.value === watchedGoldInstrument)?.unit ?? "gram";

  const requiredValid =
    isCurrency || isGold || isCrypto
      ? quantityState.valid
      : isTse
        ? // The primary stays disabled until the ticker resolves valid AND the
          // quantity is valid -- a stale/unresolved ticker never submits.
          resolveState.status === "valid" && quantityState.valid
        : isEditMode
          ? nameValid // edit-manual: identity only (value appended via Update-valuation)
          : nameValid && valueState.valid && watchedDate != null;

  const primaryDisabled = isEditMode ? !isDirty || !requiredValid : !requiredValid;

  const onSubmit = handleSubmit(async (values) => {
    try {
      const trimmedCost = values.costBasis.trim();
      const costFields = {
        cost_basis: trimmedCost ? trimmedCost : null,
        cost_currency: trimmedCost ? values.costCurrency : undefined,
      };
      if (isCurrency) {
        const base = {
          name: values.name.trim(),
          symbol: values.symbol,
          quantity: values.quantity.trim(),
          ...costFields,
        };
        if (isEditMode && asset) {
          await updateAsset.mutateAsync({ id: asset.id, ...base });
        } else {
          await createAsset.mutateAsync({ kind: "currency", ...base } as AssetCreatePayload);
        }
      } else if (isGold || isCrypto) {
        const base = {
          symbol: isGold ? values.goldInstrument : values.coin,
          quantity: values.quantity.trim(),
          ...costFields,
        };
        if (isEditMode && asset) {
          await updateAsset.mutateAsync({ id: asset.id, ...base });
        } else if (isGold) {
          await createAsset.mutateAsync({ kind: "gold", ...base } as AssetCreatePayload);
        } else {
          await createAsset.mutateAsync({ kind: "crypto", ...base } as AssetCreatePayload);
        }
      } else if (isTse) {
        // The resolved insCode (not the raw ticker) is the machine symbol; the
        // Persian ticker rides along in name (T-09-resolve / D-05).
        const base = {
          symbol: resolveState.status === "valid" ? resolveState.insCode : "",
          name: values.ticker.trim(),
          quantity: values.quantity.trim(),
          ...costFields,
        };
        if (isEditMode && asset) {
          await updateAsset.mutateAsync({ id: asset.id, ...base });
        } else {
          await createAsset.mutateAsync({ kind: "tse", ...base } as AssetCreatePayload);
        }
      } else if (isManual) {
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
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs" {...dialogProps}>
      <DialogTitle>{isEditMode ? t("assets:editAsset") : t("assets:addAsset")}</DialogTitle>
      <DialogContent>
        {/* Kind selector -- a GROUPED Select (Live-priced / Manual) since seven
            kinds don't fit as toggles in xs (§2a). LOCKED in edit (§3b). */}
        <FormControl fullWidth sx={{ mt: 1, mb: 1 }}>
          <InputLabel id="asset-kind-label">{t("assets:field.kind")}</InputLabel>
          <Select
            labelId="asset-kind-label"
            label={t("assets:field.kind")}
            value={kindChoice}
            disabled={isEditMode}
            onChange={(e) => setKindChoice(e.target.value as KindChoice)}
          >
            <ListSubheader>{t("assets:kindGroup.livePriced")}</ListSubheader>
            <MenuItem value="currency">{t("assets:kind.currency")}</MenuItem>
            <MenuItem value="gold">{t("assets:kind.gold")}</MenuItem>
            <MenuItem value="crypto">{t("assets:kind.crypto")}</MenuItem>
            <MenuItem value="tse">{t("assets:kind.tse")}</MenuItem>
            <ListSubheader>{t("assets:kindGroup.manual")}</ListSubheader>
            <MenuItem value="real_estate">{t("assets:kind.realEstate")}</MenuItem>
            <MenuItem value="vehicle">{t("assets:kind.vehicle")}</MenuItem>
            <MenuItem value="other">{t("assets:kind.other")}</MenuItem>
          </Select>
        </FormControl>

        {/* Name -- required for manual, optional label for currency; hidden for
            gold/crypto/tse (the instrument/coin/ticker is the identity). */}
        {(isCurrency || isManual) && (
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
        )}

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
          </>
        )}

        {/* Gold branch -- curated instrument Select + quantity with the
            instrument's UNIT adornment (g / coin), not a currency code (§2b). */}
        {isGold && (
          <>
            <Typography id="asset-gold-instrument-label" variant="body2" sx={{ mt: 2 }}>
              {t("assets:field.goldInstrument")}
            </Typography>
            <Controller
              name="goldInstrument"
              control={control}
              render={({ field }) => (
                <Select {...field} fullWidth labelId="asset-gold-instrument-label">
                  {GOLD_OPTIONS.map((opt) => (
                    <MenuItem key={opt.value} value={opt.value}>
                      {t(`assets:instrument.${opt.i18n}`)}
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
                    input: amountAdornment(t(`assets:unit.${goldUnit}`)),
                  }}
                />
              )}
            />
          </>
        )}

        {/* Crypto branch -- curated coin Select + quantity with the coin SYMBOL
            adornment (<bdi>), up to 8 dp, never clamped (§2c). */}
        {isCrypto && (
          <>
            <Typography id="asset-coin-label" variant="body2" sx={{ mt: 2 }}>
              {t("assets:field.coin")}
            </Typography>
            <Controller
              name="coin"
              control={control}
              render={({ field }) => (
                <Select {...field} fullWidth labelId="asset-coin-label">
                  {CRYPTO_OPTIONS.map((opt) => (
                    <MenuItem key={opt.value} value={opt.value}>
                      {t(`assets:coin.${opt.i18n}`)}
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
                    input: amountAdornment(watchedCoin),
                  }}
                />
              )}
            />
          </>
        )}

        {/* بورس / TSE branch -- a Persian-text ticker (native RTL, NOT dir="ltr")
            with the inline resolve affordance: an end-adornment CircularProgress
            while checking / a neutral success CheckCircleOutlined when valid, and
            the company name / not-found text below the field. The primary action
            is gated on resolveState.valid (§2d / T-09-resolve). */}
        {isTse && (
          <>
            <Controller
              name="ticker"
              control={control}
              render={({ field }) => (
                <TextField
                  {...field}
                  label={t("assets:field.ticker")}
                  placeholder={t("assets:field.tickerPlaceholder")}
                  fullWidth
                  margin="normal"
                  required
                  error={resolveState.status === "notFound"}
                  helperText={
                    resolveState.status === "checking"
                      ? t("assets:ticker.checking")
                      : resolveState.status === "valid"
                        ? t("assets:ticker.resolved", { name: resolveState.name })
                        : resolveState.status === "notFound"
                          ? t("assets:ticker.notFound")
                          : undefined
                  }
                  slotProps={{
                    // Persian ticker: native RTL -- NO dir="ltr" (T-09-bidi).
                    input: {
                      endAdornment: (
                        <InputAdornment position="end">
                          {resolveState.status === "checking" ? (
                            <CircularProgress
                              size={18}
                              aria-label={t("assets:ticker.checking")}
                            />
                          ) : resolveState.status === "valid" ? (
                            <CheckCircleOutlined fontSize="small" color="success" />
                          ) : null}
                        </InputAdornment>
                      ),
                    },
                  }}
                />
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
                    input: amountAdornment(t("assets:unit.shares")),
                  }}
                />
              )}
            />
          </>
        )}

        {/* Optional cost basis -> drives gain/loss; shared by every live-priced
            kind (currency/gold/crypto/tse). Omit for no delta. */}
        {isLivePriced && (
          <>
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
        {isManual && !isEditMode && (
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
