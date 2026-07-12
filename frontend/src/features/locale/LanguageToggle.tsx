import { ToggleButton, ToggleButtonGroup, Tooltip } from "@mui/material";
import { useTranslation } from "react-i18next";
import { useLocale } from "./LocaleProvider";

export function LanguageToggle() {
  const { t } = useTranslation();
  const { locale, setLocale } = useLocale();

  return (
    <ToggleButtonGroup
      value={locale}
      exclusive
      size="small"
      onChange={(_, value) => value && setLocale(value)}
      aria-label={t("common:languageToggle.tooltipToEnglish")}
    >
      <Tooltip title={t("common:languageToggle.tooltipToEnglish")}>
        <ToggleButton value="en" aria-label="EN">
          {t("common:languageToggle.en")}
        </ToggleButton>
      </Tooltip>
      <Tooltip title={t("common:languageToggle.tooltipToPersian")}>
        <ToggleButton value="fa" aria-label="فا">
          {t("common:languageToggle.fa")}
        </ToggleButton>
      </Tooltip>
    </ToggleButtonGroup>
  );
}
