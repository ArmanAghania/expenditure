import DarkMode from "@mui/icons-material/DarkMode";
import LightMode from "@mui/icons-material/LightMode";
import SettingsBrightness from "@mui/icons-material/SettingsBrightness";
import { ToggleButton, ToggleButtonGroup, Tooltip } from "@mui/material";
import { useTranslation } from "react-i18next";
import { useThemeMode } from "./ThemeModeProvider";

// Twins LanguageToggle: an immediate-apply client-state control (NOT part of the
// Settings RHF form's dirty/Save gate). The `v && setMode(v)` guard is load-bearing
// — ToggleButtonGroup fires onChange with null when the active button is re-clicked,
// and we never want to deselect into an invalid empty state.
export function ThemeModeToggle() {
  const { t } = useTranslation();
  const { mode, setMode } = useThemeMode();

  return (
    <ToggleButtonGroup
      value={mode}
      exclusive
      size="small"
      onChange={(_, value) => value && setMode(value)}
      aria-label={t("settings:themeHeading")}
    >
      <Tooltip title={t("settings:themeLight")}>
        <ToggleButton value="light" aria-label={t("settings:themeLight")}>
          <LightMode fontSize="small" />
        </ToggleButton>
      </Tooltip>
      <Tooltip title={t("settings:themeDark")}>
        <ToggleButton value="dark" aria-label={t("settings:themeDark")}>
          <DarkMode fontSize="small" />
        </ToggleButton>
      </Tooltip>
      <Tooltip title={t("settings:themeSystem")}>
        <ToggleButton value="system" aria-label={t("settings:themeSystem")}>
          <SettingsBrightness fontSize="small" />
        </ToggleButton>
      </Tooltip>
    </ToggleButtonGroup>
  );
}
