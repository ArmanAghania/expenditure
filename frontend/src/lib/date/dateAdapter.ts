import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import persian from "react-date-object/calendars/persian";
import persian_fa from "react-date-object/locales/persian_fa";
import gregorian from "react-date-object/calendars/gregorian";
import gregorian_en from "react-date-object/locales/gregorian_en";

export type CalendarPref = "jalali" | "gregorian";

// calendar_pref comes from UserSettings (authenticated) or defaults to a
// locale-derived guess pre-login: fa -> jalali, en -> gregorian (D-06 only governs
// the authenticated, persisted setting -- pre-login there is no UserSettings row
// to read yet, since no account exists).
export function useCalendarConfig(calendarPref: CalendarPref) {
  const { i18n } = useTranslation();
  return useMemo(() => {
    if (calendarPref === "jalali") {
      return { calendar: persian, locale: persian_fa };
    }
    return { calendar: gregorian, locale: gregorian_en };
  }, [calendarPref, i18n.resolvedLanguage]);
}
