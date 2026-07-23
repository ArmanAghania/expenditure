import { CacheProvider } from "@emotion/react";
import { ThemeProvider, CssBaseline } from "@mui/material";
import { useMemo, useEffect, useState, createContext, useContext, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { createLtrCache, createRtlCache } from "../../theme/emotionCache";
import { createAppTheme } from "../../theme";
import { useThemeMode } from "../theme/ThemeModeProvider";

const ltrCache = createLtrCache();
const rtlCache = createRtlCache();

type Locale = "fa" | "en";
type LocaleCtx = { locale: Locale; setLocale: (l: Locale) => void };
const LocaleContext = createContext<LocaleCtx | null>(null);
export const useLocale = () => {
  const ctx = useContext(LocaleContext);
  if (!ctx) throw new Error("useLocale must be used within LocaleProvider");
  return ctx;
};

export function LocaleProvider({ children }: { children: ReactNode }) {
  const { i18n } = useTranslation();
  const [locale, setLocaleState] = useState<Locale>(
    (i18n.resolvedLanguage as Locale) ?? "en",
  );

  const { resolvedMode } = useThemeMode();
  const direction = locale === "fa" ? "rtl" : "ltr";
  const theme = useMemo(
    () => createAppTheme(direction, resolvedMode),
    [direction, resolvedMode],
  );
  const cache = direction === "rtl" ? rtlCache : ltrCache;

  // The single effect that keeps i18next, <html dir/lang>, and theme direction in
  // lockstep -- RESEARCH.md Pitfall A: never set these three independently.
  useEffect(() => {
    document.documentElement.dir = direction;
    document.documentElement.lang = locale;
    if (i18n.resolvedLanguage !== locale) {
      i18n.changeLanguage(locale);
    }
  }, [locale, direction, i18n]);

  const setLocale = (l: Locale) => {
    setLocaleState(l);
    localStorage.setItem("locale", l);
    // Deliberately client-state-only here -- the post-login two-way sync with
    // UserSettings.locale (D-03) is wired separately by Plan 02-07's
    // features/locale/LocaleSync.tsx, which depends on both this hook and
    // Plan 02-05's useUserSettings API hooks.
  };

  return (
    <LocaleContext.Provider value={{ locale, setLocale }}>
      <CacheProvider value={cache}>
        <ThemeProvider theme={theme}>
          <CssBaseline />
          {children}
        </ThemeProvider>
      </CacheProvider>
    </LocaleContext.Provider>
  );
}
