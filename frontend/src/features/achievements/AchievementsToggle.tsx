import { Paper, Typography, Switch, FormControlLabel } from "@mui/material";
import { useTranslation } from "react-i18next";
import { Controller, type Control } from "react-hook-form";
import type { SettingsFormValues } from "../settings/NotificationsSection";

// GAME-04 / D-05 opt-out. `gamification_enabled` is a plain `UserSettings` field
// (NOT a notification pref) -- it is Controller-bound to the shared page form and
// saved by the single dirty-gated Save through the same PATCH as
// calendar_pref/default_currency. Mirrors the Phase-5 NotificationsSection Switch.
// Default ON; turning it OFF hides the nav item + Dashboard widget + earn toast
// (via 12-09 gating) while the backend keeps computing, so nothing is lost.
export function AchievementsToggle({ control }: { control: Control<SettingsFormValues> }) {
  const { t } = useTranslation("achievements");

  return (
    <Paper sx={{ p: 3, mb: 2 }}>
      <Controller
        name="gamification_enabled"
        control={control}
        render={({ field }) => (
          <FormControlLabel
            control={<Switch checked={field.value} onChange={field.onChange} />}
            label={t("settings.toggleLabel")}
          />
        )}
      />
      <Typography variant="body2" color="text.secondary">
        {t("settings.toggleHelper")}
      </Typography>
    </Paper>
  );
}
