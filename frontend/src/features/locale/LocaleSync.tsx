import { useEffect, useRef } from "react";
import { useAuthStore } from "../../auth/authStore";
import { useUserSettingsQuery, useUpdateUserSettings } from "../../lib/api/useUserSettings";
import { useLocale } from "./LocaleProvider";

/**
 * D-03 (CONTEXT.md, locked): once authenticated, UserSettings.locale is the
 * source of truth -- the header/Settings-page language toggle both reads AND
 * writes this field. Mounted once, inside every provider, in app/App.tsx.
 * Renders nothing. This is the "caller" RESEARCH.md's LocaleProvider code
 * comment refers to -- LocaleProvider itself stays client-state-only by design.
 */
export function LocaleSync() {
  const status = useAuthStore((s) => s.status);
  const { locale, setLocale } = useLocale();
  const { data } = useUserSettingsQuery();
  const updateSettings = useUpdateUserSettings();
  const lastServerValue = useRef<string | null>(null);

  // Server -> client: on the first successful settings fetch after
  // authentication, the server's saved locale wins over whatever
  // localStorage/browser guess was showing pre-login.
  useEffect(() => {
    if (status === "authenticated" && data && lastServerValue.current === null) {
      lastServerValue.current = data.locale;
      if (data.locale !== locale) setLocale(data.locale);
    }
    if (status !== "authenticated") {
      lastServerValue.current = null;
    }
  }, [status, data, locale, setLocale]);

  // Client -> server: any subsequent user-initiated toggle persists back.
  useEffect(() => {
    if (
      status === "authenticated" &&
      lastServerValue.current !== null &&
      lastServerValue.current !== locale
    ) {
      lastServerValue.current = locale;
      updateSettings.mutate({ locale });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale, status]);

  return null;
}
