import { useEffect } from "react";
import {
  Box,
  Button,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  InputAdornment,
  InputLabel,
  ListItemText,
  ListSubheader,
  MenuItem,
  OutlinedInput,
  Select,
  TextField,
  Typography,
} from "@mui/material";
import { useTranslation } from "react-i18next";
import { Controller, useForm } from "react-hook-form";
import DatePicker, { DateObject } from "react-multi-date-picker";
import { useCreateGoal, useUpdateGoal, type Goal } from "../../lib/api/useGoals";
import { useAccountsQuery } from "../../lib/api/useAccounts";
import { useAssetsQuery } from "../../lib/api/useAssets";
import { useUserSettingsQuery } from "../../lib/api/useUserSettings";
import { amountPatternFor, type CurrencyCode } from "../../lib/money/formatMoney";
import { toEnglishDigits } from "../../lib/date/persianDigits";
import { dateObjectToApi, apiToDateObject } from "../../lib/date/apiDate";
import { useCalendarConfig, type CalendarPref } from "../../lib/date/dateAdapter";
import { useLocale } from "../locale/LocaleProvider";
import { useResponsiveDialogProps } from "../../lib/ui/useResponsiveDialogProps";

// AddEditGoalDialog (GOAL-01/02, UI-SPEC §2b) -- ONE add/edit dialog mirroring
// AddAssetDialog's conventions: RHF + react-multi-date-picker + toEnglishDigits +
// amountPatternFor + dateObjectToApi. Fields: Name, Target amount (in
// default_currency, dir="ltr", digit-normalized, > 0, currency-code end-adornment),
// Deadline (Jalali in fa / Gregorian in en; wire is Gregorian ISO), and a GROUPED
// Select multiple of linked accounts/assets (>=1 required, overlap allowed -- D-02).
// The primary is disabled until name + target(>0) + deadline + >=1 link are valid;
// every mutation invalidates ["goals"] via the hook so the list + progress refresh.

// Linked-item Select values encode kind + PK so accounts and assets share one
// grouped multi-select without id collisions (account:12 vs asset:12).
const ACCOUNT_PREFIX = "account:";
const ASSET_PREFIX = "asset:";

export type AddEditGoalDialogProps = {
  open: boolean;
  onClose: () => void;
  goal?: Goal | null; // present => edit mode (pre-filled)
  onSaved: () => void;
  onError: () => void;
};

type GoalFormValues = {
  name: string;
  target: string;
  deadline: DateObject | null;
  links: string[]; // encoded "account:<id>" / "asset:<id>"
};

/** Wire amount ("5000.000") -> unsigned input magnitude with trailing zeros
 *  trimmed, satisfying the per-currency unsigned pattern. String-only. */
function wireAmountToInput(amount: string | null): string {
  if (!amount) return "";
  const unsigned = amount.replace(/^[-+]/, "");
  if (!unsigned.includes(".")) return unsigned;
  return unsigned.replace(/0+$/, "").replace(/\.$/, "");
}

export function AddEditGoalDialog({
  open,
  onClose,
  goal = null,
  onSaved,
  onError,
}: AddEditGoalDialogProps) {
  const { t } = useTranslation(["goals", "transactions", "common"]);
  const dialogProps = useResponsiveDialogProps();
  const { locale } = useLocale();
  const { data: settings } = useUserSettingsQuery();
  const defaultCurrency = (settings?.default_currency ?? "IRR") as CurrencyCode;
  const calendarPref: CalendarPref =
    settings?.calendar_pref ?? (locale === "fa" ? "jalali" : "gregorian");
  const { calendar, locale: dateLocale } = useCalendarConfig(calendarPref);

  const { data: accounts = [] } = useAccountsQuery();
  const { data: assets = [] } = useAssetsQuery();

  const createGoal = useCreateGoal();
  const updateGoal = useUpdateGoal();
  const isEditMode = goal != null;

  const {
    control,
    handleSubmit,
    reset,
    watch,
    formState: { isDirty },
  } = useForm<GoalFormValues>({
    defaultValues: { name: "", target: "", deadline: null, links: [] },
  });

  // (Re-)derive the form whenever the dialog opens or the target changes.
  useEffect(() => {
    if (!open) return;
    if (goal) {
      reset({
        name: goal.name ?? "",
        target: wireAmountToInput(goal.target),
        deadline: apiToDateObject(goal.deadline, calendar, dateLocale),
        links: [
          ...goal.accounts.map((id) => `${ACCOUNT_PREFIX}${id}`),
          ...goal.assets.map((id) => `${ASSET_PREFIX}${id}`),
        ],
      });
    } else {
      reset({ name: "", target: "", deadline: null, links: [] });
    }
  }, [open, goal, calendar, dateLocale, reset]);

  const watchedName = watch("name");
  const watchedTarget = watch("target");
  const watchedDeadline = watch("deadline");
  const watchedLinks = watch("links");

  // Unsigned amount validity for the target field (per default_currency pattern),
  // rejecting empty and zero -- target must be > 0 (GOAL-01). String-only, no Number.
  const trimmedTarget = (watchedTarget ?? "").trim();
  const targetMatches = amountPatternFor(defaultCurrency, "unsigned").test(trimmedTarget);
  const targetIsZero = /^0*(\.0*)?$/.test(trimmedTarget);
  const targetValid = trimmedTarget.length > 0 && targetMatches && !targetIsZero;
  const targetShowInvalid = trimmedTarget.length > 0 && (!targetMatches || targetIsZero);

  const nameValid = watchedName.trim().length > 0;
  const linksValid = (watchedLinks?.length ?? 0) >= 1;
  const requiredValid = nameValid && targetValid && watchedDeadline != null && linksValid;
  const primaryDisabled = isEditMode ? !isDirty || !requiredValid : !requiredValid;

  const labelForValue = (value: string): string => {
    if (value.startsWith(ACCOUNT_PREFIX)) {
      const id = value.slice(ACCOUNT_PREFIX.length);
      const acct = accounts.find((a) => String(a.id) === id);
      return acct?.name ?? id;
    }
    const id = value.slice(ASSET_PREFIX.length);
    const asset = assets.find((a) => String(a.id) === id);
    return asset?.name || asset?.display_name || asset?.symbol || id;
  };

  const onSubmit = handleSubmit(async (values) => {
    try {
      // PK parse (integers, NOT money) -> the M2M payload arrays.
      const accountIds = values.links
        .filter((v) => v.startsWith(ACCOUNT_PREFIX))
        .map((v) => Number(v.slice(ACCOUNT_PREFIX.length)));
      const assetIds = values.links
        .filter((v) => v.startsWith(ASSET_PREFIX))
        .map((v) => Number(v.slice(ASSET_PREFIX.length)));
      const base = {
        name: values.name.trim(),
        target: values.target.trim(), // decimal STRING on the wire -- never Number
        currency: defaultCurrency,
        deadline: values.deadline ? dateObjectToApi(values.deadline) : "", // Gregorian ISO
        accounts: accountIds,
        assets: assetIds,
      };
      if (isEditMode && goal) {
        await updateGoal.mutateAsync({ id: goal.id, ...base });
      } else {
        await createGoal.mutateAsync(base);
      }
      onSaved();
      onClose();
    } catch {
      onError();
    }
  });

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs" {...dialogProps}>
      <DialogTitle>{isEditMode ? t("goals:edit") : t("goals:add")}</DialogTitle>
      <DialogContent>
        {/* Name -- required. */}
        <Controller
          name="name"
          control={control}
          render={({ field }) => (
            <TextField
              {...field}
              label={t("goals:field.name")}
              fullWidth
              margin="normal"
              required
              error={watchedName.trim().length === 0 && watchedName.length > 0}
              helperText={
                watchedName.trim().length === 0 && watchedName.length > 0
                  ? t("goals:validation.name")
                  : undefined
              }
            />
          )}
        />

        {/* Target amount -- in default_currency: dir="ltr", digit-normalized, > 0,
            with a neutral currency-code end-adornment. */}
        <Controller
          name="target"
          control={control}
          render={({ field }) => (
            <TextField
              {...field}
              onChange={(e) => field.onChange(toEnglishDigits(e.target.value))}
              label={t("goals:field.target")}
              fullWidth
              margin="normal"
              required
              error={targetShowInvalid}
              helperText={targetShowInvalid ? t("goals:validation.target") : undefined}
              slotProps={{
                htmlInput: { dir: "ltr", inputMode: "decimal" },
                input: {
                  endAdornment: (
                    <InputAdornment position="end">
                      <bdi>{defaultCurrency}</bdi>
                    </InputAdornment>
                  ),
                },
              }}
            />
          )}
        />

        {/* Deadline -- Jalali in fa / Gregorian in en; wire is Gregorian ISO. */}
        <Box sx={{ mt: 2, mb: 1 }}>
          <Typography
            variant="body2"
            component="label"
            htmlFor="goal-deadline-input"
            sx={{ display: "block", mb: 0.5 }}
          >
            {t("goals:field.deadline")}
          </Typography>
          <Controller
            name="deadline"
            control={control}
            render={({ field }) => (
              <DatePicker
                id="goal-deadline-input"
                aria-label={t("goals:field.deadline")}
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

        {/* Linked accounts & assets -- a GROUPED Select multiple (Accounts / Assets)
            with checkbox rows + chip renderValue; >=1 required (overlap allowed). */}
        <FormControl fullWidth margin="normal">
          <InputLabel id="goal-links-label">{t("goals:field.links")}</InputLabel>
          <Controller
            name="links"
            control={control}
            render={({ field }) => (
              <Select
                {...field}
                labelId="goal-links-label"
                multiple
                input={<OutlinedInput label={t("goals:field.links")} />}
                renderValue={(selected) => (
                  <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5 }}>
                    {(selected as string[]).map((value) => (
                      <Chip key={value} size="small" label={<bdi>{labelForValue(value)}</bdi>} />
                    ))}
                  </Box>
                )}
              >
                <ListSubheader>{t("goals:linkGroup.accounts")}</ListSubheader>
                {accounts.map((a) => {
                  const value = `${ACCOUNT_PREFIX}${a.id}`;
                  return (
                    <MenuItem key={value} value={value}>
                      <Checkbox checked={(field.value ?? []).includes(value)} />
                      <ListItemText primary={a.name} />
                    </MenuItem>
                  );
                })}
                <ListSubheader>{t("goals:linkGroup.assets")}</ListSubheader>
                {assets.map((a) => {
                  const value = `${ASSET_PREFIX}${a.id}`;
                  return (
                    <MenuItem key={value} value={value}>
                      <Checkbox checked={(field.value ?? []).includes(value)} />
                      <ListItemText primary={a.name || a.display_name || a.symbol} />
                    </MenuItem>
                  );
                })}
              </Select>
            )}
          />
        </FormControl>
      </DialogContent>
      <DialogActions>
        <Button variant="text" onClick={onClose}>
          {t("common:cancel")}
        </Button>
        <Button variant="contained" onClick={onSubmit} disabled={primaryDisabled}>
          {isEditMode ? t("transactions:saveChanges") : t("goals:add")}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
