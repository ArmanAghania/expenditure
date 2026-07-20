import { Box, Card, IconButton, LinearProgress, Tooltip, Typography } from "@mui/material";
// Icon export names verified in the running container against @mui/icons-material
// before import (the -Outlined lesson / UI-SPEC Note #8): CalendarMonth.js /
// Link.js / EditOutlined.js / DeleteOutlined.js all present. All are non-directional
// glyphs -- they never mirror under RTL.
import EditOutlined from "@mui/icons-material/EditOutlined";
import DeleteOutlined from "@mui/icons-material/DeleteOutlined";
import CalendarMonth from "@mui/icons-material/CalendarMonth";
import LinkIcon from "@mui/icons-material/Link";
import { useTranslation } from "react-i18next";
import { type Goal } from "../../lib/api/useGoals";
import { useUserSettingsQuery } from "../../lib/api/useUserSettings";
import { formatMoney, type CurrencyCode } from "../../lib/money/formatMoney";
import { toPersianDigits } from "../../lib/date/persianDigits";
import { apiToDateObject } from "../../lib/date/apiDate";
import { useCalendarConfig, type CalendarPref } from "../../lib/date/dateAdapter";
import { useLocale } from "../locale/LocaleProvider";
import { StalePriceBadge } from "../assets/StalePriceBadge";
import { Stamp } from "../../components/almanac";
import { rawPercent } from "./percent";

// GoalCard (GOAL-03, UI-SPEC §2a) -- a secondary-surface card showing auto-derived
// progress: a determinate LinearProgress clamped at 100% VISUALLY (accent fill)
// beside the HONEST raw % (Heading role, neutral -- may exceed 100%), the
// "{{current}} / {{target}}" figures via formatMoney (Persian digits in fa), a
// reused StalePriceBadge when any linked asset's price is stale (the total is NEVER
// blanked), a neutral deadline (no urgency/pace styling -- v2), and a linked count.
// Money discipline (T-11-float): every figure renders via formatMoney on the API's
// decimal STRINGS; the ONLY numeric coercion is the geometry-only rawPercent helper
// (bar width), which lives in a separate module so THIS file has zero float coercion
// in its display pipeline.

export type GoalCardProps = {
  goal: Goal;
  onEdit: (goal: Goal) => void;
  onDelete: (goal: Goal) => void;
};

export function GoalCard({ goal, onEdit, onDelete }: GoalCardProps) {
  const { t } = useTranslation(["goals", "transactions"]);
  const { locale } = useLocale();
  const { data: settings } = useUserSettingsQuery();
  const defaultCurrency = (settings?.default_currency ?? "IRR") as CurrencyCode;
  const calendarPref: CalendarPref =
    settings?.calendar_pref ?? (locale === "fa" ? "jalali" : "gregorian");
  const { calendar, locale: dateLocale } = useCalendarConfig(calendarPref);

  const { progress } = goal;

  // Geometry only: clamp the bar FILL at 100% while the LABEL shows the honest raw
  // percentage (may exceed 100% for an over-funded goal, e.g. «۱۲۰٪»). rawPercent
  // lives in ./percent so NO float coercion appears in this money-display file.
  const rawPct = rawPercent(progress.progress_pct);
  const barValue = Math.min(rawPct, 100);
  const isReached = rawPct >= 100;

  // The honest % label -- a plain ratio (Persian digits in fa), NOT formatMoney and
  // never grouped; the `%` travels with its numeral run inside a <bdi>.
  const pctLabel = `${locale === "fa" ? toPersianDigits(progress.progress_pct) : progress.progress_pct}%`;

  const linkedCount = goal.accounts.length + goal.assets.length;
  const deadlineText = apiToDateObject(goal.deadline, calendar, dateLocale).format("YYYY/MM/DD");

  return (
    <Card
      className="goal-card"
      sx={{ bgcolor: "background.paper", border: "1px solid", borderColor: "leaf.main", p: 3, mb: 1 }}
    >
      {/* Primary line: name at the logical start, Edit/Delete actions at the end. */}
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 1,
        }}
      >
        <Typography variant="body1" noWrap sx={{ minWidth: 0 }}>
          {goal.name}
        </Typography>
        <Box sx={{ display: "flex", flexShrink: 0 }}>
          <Tooltip title={t("transactions:editTooltip")}>
            <IconButton
              aria-label={t("transactions:editTooltip")}
              sx={{ width: 44, height: 44 }}
              onClick={() => onEdit(goal)}
            >
              <EditOutlined />
            </IconButton>
          </Tooltip>
          {/* Neutral trash (no Destructive-red) -- goal delete is reversible (§5). */}
          <Tooltip title={t("transactions:deleteTooltip")}>
            <IconButton
              aria-label={t("transactions:deleteTooltip")}
              sx={{ width: 44, height: 44 }}
              onClick={() => onDelete(goal)}
            >
              <DeleteOutlined />
            </IconButton>
          </Tooltip>
        </Box>
      </Box>

      {/* Progress row: the raw % (focal figure, NEUTRAL ivory -- a plain ratio, never
          money) + the almanac "Reached" Stamp (tone=paid -> grow) at >=100%, then the
          turq-on-leaf bar that draws in on load (GoalsPage owns the load sequence). */}
      <Box sx={{ mt: 1 }}>
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 1,
            mb: 0.5,
          }}
        >
          {/* headlineFigure-scaled focal ratio; NEUTRAL ivory (progress is not income). */}
          <Typography variant="sectionHeading" color="text.primary">
            <bdi>{pctLabel}</bdi>
          </Typography>
          {isReached && <Stamp label={t("goals:reached")} tone="paid" />}
        </Box>
        {/* turq fill on a leaf hairline track -- the goal bar (progress is not income, so
            never gold). Fill clamps at 100% (barValue); MUI respects theme.direction so it
            grows from the reading-start edge. `goal-bar` lets the page draw it on load;
            the draw helper self-guards reduced-motion (snaps to the final width). */}
        <LinearProgress
          className="goal-bar"
          variant="determinate"
          value={barValue}
          aria-label={pctLabel}
          sx={{
            height: 6,
            borderRadius: 1,
            bgcolor: "leaf.main",
            "& .MuiLinearProgress-bar": { bgcolor: "turq.main" },
          }}
        />
      </Box>

      {/* Figures line: "{{current}} / {{target}}" via formatMoney (neutral) + the
          reused StalePriceBadge beside the total when any linked asset is stale --
          the total is ALWAYS shown regardless (last-known counts, D-02). */}
      <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, mt: 1 }}>
        <Typography variant="body2" color="text.secondary">
          <bdi>
            {t("goals:progress.figures", {
              current: formatMoney(progress.current, defaultCurrency, locale),
              target: formatMoney(progress.target, defaultCurrency, locale),
            })}
          </bdi>
        </Typography>
        <StalePriceBadge
          isStale={progress.is_stale}
          lastSuccessfulFetchAt={progress.last_successful_fetch_at}
        />
      </Box>

      {/* Deadline line: neutral, NO urgency/overdue styling (pace is v2, D-01). */}
      <Box
        sx={{ display: "flex", alignItems: "center", gap: 0.5, mt: 0.5, color: "text.secondary" }}
      >
        <CalendarMonth fontSize="small" />
        <Typography variant="body2" color="text.secondary">
          <bdi>{t("goals:deadline", { date: deadlineText })}</bdi>
        </Typography>
      </Box>

      {/* Linked line: a compact count of linked accounts + assets. */}
      <Box
        sx={{ display: "flex", alignItems: "center", gap: 0.5, mt: 0.5, color: "text.secondary" }}
      >
        <LinkIcon fontSize="small" />
        <Typography variant="body2" color="text.secondary">
          {t("goals:linkedCount", { count: linkedCount })}
        </Typography>
      </Box>
    </Card>
  );
}
