import { Box, Button, MenuItem, Paper, TextField, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import DatePicker, { DateObject } from "react-multi-date-picker";
import { useAccountsQuery } from "../../lib/api/useAccounts";
import { useCategoriesQuery } from "../../lib/api/useCategories";
import { useUserSettingsQuery } from "../../lib/api/useUserSettings";
import type { TransactionFilters } from "../../lib/api/useTransactions";
import { amountPatternFor } from "../../lib/money/formatMoney";
import { toEnglishDigits } from "../../lib/date/persianDigits";
import { dateObjectToApi, apiToDateObject } from "../../lib/date/apiDate";
import { useCalendarConfig, type CalendarPref } from "../../lib/date/dateAdapter";
import { useLocale } from "../locale/LocaleProvider";

// TXN-06 filter bar (UI-SPEC §2a): From/To date pickers in the USER'S
// calendar, account + category selects, min/max amount bounds, and a
// conditional Clear-filters action. Every control commits on change -- there
// is no Apply button. date_from/date_to values are ALWAYS Gregorian ISO on
// the wire: the pickers hold display-calendar DateObjects and every value
// passes through dateObjectToApi before entering filter state (Pitfall 6).

export type FilterBarProps = {
  filters: TransactionFilters;
  onChange: (next: TransactionFilters) => void;
  defaultFilters: TransactionFilters;
};

const FILTER_KEYS = [
  "date_from",
  "date_to",
  "account",
  "category",
  "amount_min",
  "amount_max",
] as const;

// Value-level comparison shared with TransactionsPage (never-used vs
// filtered-empty branching relies on the exact same equality the Clear
// button's visibility uses).
export function filtersEqual(a: TransactionFilters, b: TransactionFilters): boolean {
  return FILTER_KEYS.every((key) => a[key] === b[key]);
}

// Amount bounds span accounts (and therefore currencies), so only the
// digits/decimal FORMAT is validated -- XAU's 3 places is the most permissive
// per-currency limit and matches the backend's storage precision.
const AMOUNT_BOUND_PATTERN = amountPatternFor("XAU", "unsigned");

export function FilterBar({ filters, onChange, defaultFilters }: FilterBarProps) {
  const { t } = useTranslation(["transactions"]);
  const { locale } = useLocale();
  const { data: settings } = useUserSettingsQuery();
  // Same source as AddTransactionDialog: the persisted calendar_pref, with a
  // locale-derived guess before the settings query resolves.
  const calendarPref: CalendarPref =
    settings?.calendar_pref ?? (locale === "fa" ? "jalali" : "gregorian");
  const { calendar, locale: dateLocale } = useCalendarConfig(calendarPref);

  const { data: accounts = [] } = useAccountsQuery();
  const { data: expenseCategories = [] } = useCategoriesQuery("expense");
  const { data: incomeCategories = [] } = useCategoriesQuery("income");

  // Archived accounts are excluded from the picker; their historical rows
  // still surface under "All accounts" (UI-SPEC §2a).
  const activeAccounts = accounts.filter((a) => !a.is_archived);
  // Both category types are legitimate filter targets (expense first).
  const allCategories = [...expenseCategories, ...incomeCategories];

  const handleDateChange = (key: "date_from" | "date_to") => (d: DateObject | null) => {
    const next = { ...filters };
    if (d) {
      // The ONLY path a picked date takes into filter state: Gregorian ISO.
      next[key] = dateObjectToApi(d);
    } else {
      delete next[key];
    }
    onChange(next);
  };

  const handleSelectChange =
    (key: "account" | "category") => (event: { target: { value: unknown } }) => {
      const value = event.target.value;
      const next = { ...filters };
      if (value === "" || value === undefined) {
        delete next[key]; // "All ..." removes the key entirely
      } else {
        next[key] = Number(value);
      }
      onChange(next);
    };

  const handleAmountChange =
    (key: "amount_min" | "amount_max") => (event: { target: { value: string } }) => {
      const normalized = toEnglishDigits(event.target.value);
      const next = { ...filters };
      if (normalized.trim() === "") {
        delete next[key];
      } else {
        next[key] = normalized; // Decimal magnitude STRING -- never a Number
      }
      onChange(next);
    };

  const amountFieldError = (value: string | undefined): boolean =>
    value !== undefined && value.trim().length > 0 && !AMOUNT_BOUND_PATTERN.test(value.trim());

  const showClearFilters = !filtersEqual(filters, defaultFilters);

  const renderDateField = (key: "date_from" | "date_to", labelKey: string) => (
    <Box sx={{ minWidth: 160, flex: { xs: "1 1 auto", md: "0 1 auto" } }}>
      <Typography
        variant="body2"
        component="label"
        htmlFor={`filter-${key}-input`}
        sx={{ display: "block", mb: 0.5 }}
      >
        {t(labelKey)}
      </Typography>
      <DatePicker
        id={`filter-${key}-input`}
        aria-label={t(labelKey)}
        calendar={calendar}
        locale={dateLocale}
        value={filters[key] ? apiToDateObject(filters[key]!, calendar, dateLocale) : null}
        onChange={handleDateChange(key)}
        containerStyle={{ width: "100%" }}
        style={{ width: "100%", height: "40px", padding: "8px" }}
      />
    </Box>
  );

  return (
    <Paper sx={{ p: 3, mb: 3 }}>
      <Box
        sx={{
          display: "flex",
          flexDirection: { xs: "column", md: "row" },
          flexWrap: "wrap",
          alignItems: { xs: "stretch", md: "flex-end" },
          gap: 1,
        }}
      >
        {renderDateField("date_from", "transactions:filterFromDate")}
        {renderDateField("date_to", "transactions:filterToDate")}

        <TextField
          select
          label={t("transactions:accountLabel")}
          value={filters.account ?? ""}
          onChange={handleSelectChange("account")}
          size="small"
          sx={{ minWidth: 160, flex: { xs: "1 1 auto", md: "0 1 auto" } }}
        >
          <MenuItem value="">{t("transactions:filterAllAccounts")}</MenuItem>
          {activeAccounts.map((a) => (
            <MenuItem key={a.id} value={a.id}>
              {a.name}
            </MenuItem>
          ))}
        </TextField>

        <TextField
          select
          label={t("transactions:categoryLabel")}
          value={filters.category ?? ""}
          onChange={handleSelectChange("category")}
          size="small"
          sx={{ minWidth: 160, flex: { xs: "1 1 auto", md: "0 1 auto" } }}
        >
          <MenuItem value="">{t("transactions:filterAllCategories")}</MenuItem>
          {allCategories.map((c) => (
            <MenuItem key={c.id} value={c.id}>
              {c.name}
            </MenuItem>
          ))}
        </TextField>

        <TextField
          label={t("transactions:filterMinAmount")}
          value={filters.amount_min ?? ""}
          onChange={handleAmountChange("amount_min")}
          error={amountFieldError(filters.amount_min)}
          helperText={amountFieldError(filters.amount_min) ? t("transactions:invalidAmount") : undefined}
          size="small"
          sx={{ minWidth: 120, flex: { xs: "1 1 auto", md: "0 1 auto" } }}
          slotProps={{ htmlInput: { dir: "ltr", inputMode: "decimal" } }}
        />

        <TextField
          label={t("transactions:filterMaxAmount")}
          value={filters.amount_max ?? ""}
          onChange={handleAmountChange("amount_max")}
          error={amountFieldError(filters.amount_max)}
          helperText={amountFieldError(filters.amount_max) ? t("transactions:invalidAmount") : undefined}
          size="small"
          sx={{ minWidth: 120, flex: { xs: "1 1 auto", md: "0 1 auto" } }}
          slotProps={{ htmlInput: { dir: "ltr", inputMode: "decimal" } }}
        />

        {showClearFilters && (
          <Button onClick={() => onChange(defaultFilters)} sx={{ alignSelf: { md: "center" } }}>
            {t("transactions:clearFilters")}
          </Button>
        )}
      </Box>
    </Paper>
  );
}
