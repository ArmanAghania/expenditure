import { Chip, Tooltip } from "@mui/material";
import Schedule from "@mui/icons-material/Schedule";
import { useTranslation } from "react-i18next";
import { useUserSettingsQuery } from "../../lib/api/useUserSettings";
import { type CalendarPref } from "../../lib/date/dateAdapter";
import { useLocale } from "../locale/LocaleProvider";
import { staleAbsoluteDate, staleRelativeTime } from "./staleRelativeTime";

// StalePriceBadge (ASSET-06 / D-10) -- the phase's load-bearing GENERIC stale
// indicator. It is driven purely by two source-agnostic props so every Phase-9
// source (gold/crypto/TSE) reports staleness through THIS component with no
// re-architecture. NO per-asset-kind special-casing lives here.
export type StalePriceBadgeProps = {
  /** The catalog source's last successful fetch timestamp (ISO), or null when never fetched. */
  lastSuccessfulFetchAt: string | null;
  /** Server-computed staleness flag; the badge renders nothing when false. */
  isStale: boolean;
};

/**
 * A neutral outlined Chip (clock glyph + "Rate from N ago", absolute-date
 * fall-through, "Last updated {{date}}" tooltip) shown ALONGSIDE a value whose
 * underlying catalog rate is stale.
 *
 * Deliberately NEUTRAL (text.secondary, outlined) per Color Notes #2 -- never an
 * alarming/Attention red and never a cautionary tint: a stale rate is informational,
 * not user-actionable, so a loud color would misread. The badge NEVER replaces the value -- the
 * caller always shows the last-known figure alongside it (ASSET-06, Pitfall 5).
 * Renders `null` when `isStale` is false. Null-safe on a never-fetched source.
 */
export function StalePriceBadge({ lastSuccessfulFetchAt, isStale }: StalePriceBadgeProps) {
  const { t } = useTranslation("assets");
  const { locale } = useLocale();
  const { data: settings } = useUserSettingsQuery();

  // Hooks must run before the early return -- derive display config first.
  const calendarPref: CalendarPref =
    settings?.calendar_pref ?? (locale === "fa" ? "jalali" : "gregorian");

  // Informational indicator, not a replacement: nothing renders when fresh.
  if (!isStale) return null;

  const bucket = staleRelativeTime(lastSuccessfulFetchAt, new Date(), t, calendarPref, locale);
  const label =
    "relative" in bucket
      ? t("stale.relative", { relative: bucket.relative })
      : t("stale.absolute", { date: bucket.absolute });

  // Full absolute date for certainty in the tooltip / aria-label.
  const absoluteDate = staleAbsoluteDate(lastSuccessfulFetchAt, calendarPref, locale);
  const tooltipTitle = t("stale.tooltip", { date: absoluteDate });

  return (
    <Tooltip title={tooltipTitle}>
      <Chip
        variant="outlined"
        size="small"
        // Schedule is a non-directional clock glyph -- it never mirrors under RTL.
        icon={<Schedule fontSize="small" />}
        label={label}
        aria-label={tooltipTitle}
        sx={{ color: "text.secondary" }}
      />
    </Tooltip>
  );
}
