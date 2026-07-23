import { useEffect, useState } from "react";
import {
  Container, Paper, Typography, Box, Select, MenuItem, ToggleButtonGroup,
  ToggleButton, Button, Snackbar, Alert,
} from "@mui/material";
import { useTranslation } from "react-i18next";
import { useForm, Controller } from "react-hook-form";
import { useUserSettingsQuery, useUpdateUserSettings } from "../../lib/api/useUserSettings";
import {
  useNotificationPreferencesQuery,
  useUpdateNotificationPreferences,
} from "../../lib/api/useNotificationPreferences";
import { LanguageToggle } from "../locale/LanguageToggle";
import { ThemeModeToggle } from "../theme/ThemeModeToggle";
import { Masthead } from "../../components/almanac";
import { CURRENCY_OPTIONS } from "../../lib/currency/currencyOptions";
import { NotificationsSection, type SettingsFormValues } from "./NotificationsSection";
import { AchievementsToggle } from "../achievements/AchievementsToggle";

// The four preference fields belong to the SAME page form as the settings
// fields (05-UI-SPEC §2 form-membership rule); the single Save button PATCHes
// each endpoint independently, only when that endpoint's own fields are dirty.
const PREF_KEYS = [
  "in_app_enabled",
  "email_enabled",
  "telegram_enabled",
  "lead_time_days",
] as const;
type PrefKey = (typeof PREF_KEYS)[number];

export function SettingsPage() {
  const { t } = useTranslation(["settings", "common"]);
  const { data: settingsData } = useUserSettingsQuery();
  const { data: prefsData } = useNotificationPreferencesQuery();
  const updateSettings = useUpdateUserSettings();
  const updatePrefs = useUpdateNotificationPreferences();
  const [snackbar, setSnackbar] = useState<{ open: boolean; severity: "success" | "error" }>({
    open: false,
    severity: "success",
  });

  const {
    control,
    handleSubmit,
    reset,
    formState: { isDirty, isValid, dirtyFields },
  } = useForm<SettingsFormValues>({
    mode: "onChange",
    defaultValues: {
      calendar_pref: "jalali",
      default_currency: "IRR",
      gamification_enabled: true,
      in_app_enabled: true,
      email_enabled: true,
      telegram_enabled: true,
      lead_time_days: "3",
    },
  });

  // Hydrate-reset only once BOTH queries have resolved, so the merged form
  // baseline is complete and dirty-tracking starts from real server values.
  useEffect(() => {
    if (settingsData && prefsData) {
      reset({
        calendar_pref: settingsData.calendar_pref,
        default_currency: settingsData.default_currency,
        gamification_enabled: settingsData.gamification_enabled,
        in_app_enabled: prefsData.in_app_enabled,
        email_enabled: prefsData.email_enabled,
        telegram_enabled: prefsData.telegram_enabled,
        lead_time_days: String(prefsData.lead_time_days),
      });
    }
  }, [settingsData, prefsData, reset]);

  const onSubmit = handleSubmit(async (values) => {
    const settingsDirty = Object.keys(dirtyFields).some(
      (k) => !PREF_KEYS.includes(k as PrefKey),
    );
    const prefsDirty = PREF_KEYS.some((k) => dirtyFields[k]);

    try {
      let mergedSettings = {
        calendar_pref: values.calendar_pref,
        default_currency: values.default_currency,
        gamification_enabled: values.gamification_enabled,
      };
      if (settingsDirty) {
        const updated = await updateSettings.mutateAsync(mergedSettings);
        mergedSettings = {
          calendar_pref: updated.calendar_pref,
          default_currency: updated.default_currency,
          gamification_enabled: updated.gamification_enabled,
        };
      }

      let mergedPrefs = {
        in_app_enabled: values.in_app_enabled,
        email_enabled: values.email_enabled,
        telegram_enabled: values.telegram_enabled,
        lead_time_days: values.lead_time_days,
      };
      if (prefsDirty) {
        const updated = await updatePrefs.mutateAsync({
          in_app_enabled: values.in_app_enabled,
          email_enabled: values.email_enabled,
          telegram_enabled: values.telegram_enabled,
          lead_time_days: Number(values.lead_time_days),
        });
        mergedPrefs = {
          in_app_enabled: updated.in_app_enabled,
          email_enabled: updated.email_enabled,
          telegram_enabled: updated.telegram_enabled,
          lead_time_days: String(updated.lead_time_days),
        };
      }

      reset({ ...mergedSettings, ...mergedPrefs });
      setSnackbar({ open: true, severity: "success" });
    } catch {
      setSnackbar({ open: true, severity: "error" });
    }
  });

  return (
    <Container maxWidth="sm" sx={{ py: 3 }}>
      <Box sx={{ mb: 3 }}>
        <Masthead title={t("settings:pageHeading")} />
      </Box>

      <Paper sx={{ p: 3, mb: 2 }}>
        <Typography variant="subtitle1" gutterBottom>{t("settings:languageRegionHeading")}</Typography>
        <LanguageToggle />
      </Paper>

      {/* Theme is display-preference CLIENT state (immediate-apply via useThemeMode),
          deliberately OUTSIDE the RHF form — like LanguageToggle, it must never trip
          the form's isDirty/Save gate (Pitfall 7 / D-03). Not RHF-managed: no
          defaultValues/reset entry, not field-wrapped. */}
      <Paper sx={{ p: 3, mb: 2 }}>
        <Typography variant="subtitle1" gutterBottom>{t("settings:themeHeading")}</Typography>
        <ThemeModeToggle />
      </Paper>

      <Paper sx={{ p: 3, mb: 2 }}>
        <Typography variant="subtitle1" gutterBottom>{t("settings:calendarHeading")}</Typography>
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
        <Typography variant="subtitle1" gutterBottom>{t("settings:currencyHeading")}</Typography>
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

      <AchievementsToggle control={control} />

      <NotificationsSection control={control} formDirty={isDirty} />

      <Box sx={{ display: "flex", justifyContent: "flex-end" }}>
        <Button variant="contained" disabled={!isDirty || !isValid} onClick={onSubmit}>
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
