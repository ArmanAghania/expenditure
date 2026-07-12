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
  // Set for exactly one effect pass: the render where we're applying the
  // server's locale that we just pushed via setLocale() below. Without this,
  // a second effect (or this same effect re-running before the setLocale
  // state update has been applied) could mistake that transition for a
  // user-initiated change and PATCH the *pre-sync* locale back to the
  // server -- see CR-02.
  const syncingFromServer = useRef(false);

  // Single effect: consolidates "server -> client" (initial sync-on-login)
  // and "client -> server" (user-initiated toggle persists back) so the
  // "just synced from server" transition can never be misread, in the same
  // commit, as a user-initiated change that needs to be written back.
  useEffect(() => {
    if (status === "authenticated" && data && lastServerValue.current === null) {
      lastServerValue.current = data.locale;
      if (data.locale !== locale) {
        syncingFromServer.current = true;
        setLocale(data.locale);
      }
      return;
    }
    if (status !== "authenticated") {
      lastServerValue.current = null;
      return;
    }
    if (syncingFromServer.current) {
      // This render is applying the server value set above -- not a
      // user-initiated change, so do not PATCH it back.
      syncingFromServer.current = false;
      lastServerValue.current = locale;
      return;
    }
    if (lastServerValue.current !== null && lastServerValue.current !== locale) {
      lastServerValue.current = locale;
      updateSettings.mutate({ locale });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, data, locale, setLocale]);

  return null;
}
