import { useEffect, useState } from "react";
import {
  Container, Paper, Typography, Box, Select, MenuItem, ToggleButtonGroup,
  ToggleButton, Button, Snackbar, Alert,
} from "@mui/material";
import { useTranslation } from "react-i18next";
import { useForm, Controller } from "react-hook-form";
import { useUserSettingsQuery, useUpdateUserSettings, type UserSettings } from "../../lib/api/useUserSettings";
import { LanguageToggle } from "../locale/LanguageToggle";

const CURRENCY_OPTIONS = [
  { code: "IRR", labelKey: "settings:currencyIRR" },
  { code: "USD", labelKey: "settings:currencyUSD" },
  { code: "EUR", labelKey: "settings:currencyEUR" },
  { code: "XAU", labelKey: "settings:currencyXAU" },
] as const;

export function SettingsPage() {
  const { t } = useTranslation(["settings", "common"]);
  const { data } = useUserSettingsQuery();
  const updateSettings = useUpdateUserSettings();
  const [snackbar, setSnackbar] = useState<{ open: boolean; severity: "success" | "error" }>({
    open: false,
    severity: "success",
  });

  const { control, handleSubmit, reset, formState: { isDirty } } = useForm<Pick<UserSettings, "calendar_pref" | "default_currency">>({
    defaultValues: { calendar_pref: "jalali", default_currency: "IRR" },
  });

  useEffect(() => {
    if (data) reset({ calendar_pref: data.calendar_pref, default_currency: data.default_currency });
  }, [data, reset]);

  const onSubmit = handleSubmit(async (values) => {
    try {
      const updated = await updateSettings.mutateAsync(values);
      reset({ calendar_pref: updated.calendar_pref, default_currency: updated.default_currency });
      setSnackbar({ open: true, severity: "success" });
    } catch {
      setSnackbar({ open: true, severity: "error" });
    }
  });

  return (
    <Container maxWidth="sm" sx={{ py: 3 }}>
      <Typography variant="h4" gutterBottom>{t("settings:pageHeading")}</Typography>

      <Paper sx={{ p: 3, mb: 2 }}>
        <Typography variant="h6" gutterBottom>{t("settings:languageRegionHeading")}</Typography>
        <LanguageToggle />
      </Paper>

      <Paper sx={{ p: 3, mb: 2 }}>
        <Typography variant="h6" gutterBottom>{t("settings:calendarHeading")}</Typography>
        <Controller
          name="calendar_pref"
          control={control}
          render={({ field }) => (
            <ToggleButtonGroup
              exclusive
              value={field.value}
              onChange={(_, v) => v && field.onChange(v)}
            >
              <ToggleButton value="jalali">{t("settings:calendarJalali")}</ToggleButton>
              <ToggleButton value="gregorian">{t("settings:calendarGregorian")}</ToggleButton>
            </ToggleButtonGroup>
          )}
        />
      </Paper>

      <Paper sx={{ p: 3, mb: 2 }}>
        <Typography variant="h6" gutterBottom>{t("settings:currencyHeading")}</Typography>
        <Controller
          name="default_currency"
          control={control}
          render={({ field }) => (
            <Select {...field} fullWidth>
              {CURRENCY_OPTIONS.map((opt) => (
                <MenuItem key={opt.code} value={opt.code}>{t(opt.labelKey)}</MenuItem>
              ))}
            </Select>
          )}
        />
      </Paper>

      <Box sx={{ display: "flex", justifyContent: "flex-end" }}>
        <Button variant="contained" disabled={!isDirty} onClick={onSubmit}>
          {t("settings:saveButton")}
        </Button>
      </Box>

      <Snackbar
        open={snackbar.open}
        autoHideDuration={4000}
        onClose={() => setSnackbar((s) => ({ ...s, open: false }))}
      >
        <Alert severity={snackbar.severity}>
          {snackbar.severity === "success" ? t("settings:saveSuccess") : t("settings:saveError")}
        </Alert>
      </Snackbar>
    </Container>
  );
}
