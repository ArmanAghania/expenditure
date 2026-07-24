import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Button,
  Chip,
  IconButton,
  List,
  ListItem,
  Paper,
  Tooltip,
  Typography,
} from "@mui/material";
import EditIcon from "@mui/icons-material/Edit";
import DeleteOutlinedIcon from "@mui/icons-material/DeleteOutlined";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ApartmentIcon from "@mui/icons-material/Apartment";
import DirectionsCarIcon from "@mui/icons-material/DirectionsCar";
import Inventory2Icon from "@mui/icons-material/Inventory2";
import { useTranslation } from "react-i18next";
import { type Asset, type ValuationSnapshot } from "../../lib/api/useAssets";
import { useUserSettingsQuery } from "../../lib/api/useUserSettings";
import { formatMoney, type CurrencyCode } from "../../lib/money/formatMoney";
import { apiToDateObject } from "../../lib/date/apiDate";
import { useCalendarConfig, type CalendarPref } from "../../lib/date/dateAdapter";
import { useLocale } from "../locale/LocaleProvider";
import { StalePriceBadge } from "./StalePriceBadge";
import { staleRelativeTime } from "./staleRelativeTime";

// ManualAssetAccordion (UI-SPEC §2b, ASSET-05) -- a manual asset (real-estate /
// vehicle / other) as a Phase-6-style Accordion (master -> dated detail): the
// COLLAPSED summary shows the current value (latest snapshot, converted to
// default_currency by the 08-04 serializer -- NEUTRAL, never colored) + an
// optional StalePriceBadge (only when the display conversion depended on a stale
// FX rate; an IRR-in-IRR asset is never stale, server-set is_stale) + the primary
// "Update valuation" action + neutral Edit/Delete; the EXPANDED details are the
// append-only, READ-ONLY, newest-first valuation history (D-11 audit trail feeding
// Phase 10) with a neutral "Current" chip on the latest row. No per-snapshot
// edit/delete exists -- a new value is APPENDED via Update-valuation, never an
// overwrite. Money is a decimal STRING end-to-end (formatMoney only; never Number).

export type ManualAssetAccordionProps = {
  asset: Asset;
  onEdit: (asset: Asset) => void;
  onUpdateValuation: (asset: Asset) => void;
  onDelete: (asset: Asset) => void;
};

// Newest-first ordering guaranteed client-side (the API already serves
// -as_of_date, but a defensive sort keeps the "Current" chip on the true latest
// regardless of transport ordering). Dates are "YYYY-MM-DD" -> lexicographic
// compare; ties break on the higher id (later append).
function sortNewestFirst(snapshots: ValuationSnapshot[]): ValuationSnapshot[] {
  return [...snapshots].sort((a, b) => {
    if (a.as_of_date !== b.as_of_date) return a.as_of_date < b.as_of_date ? 1 : -1;
    return b.id - a.id;
  });
}

export function ManualAssetAccordion({
  asset,
  onEdit,
  onUpdateValuation,
  onDelete,
}: ManualAssetAccordionProps) {
  const { t } = useTranslation(["assets", "transactions"]);
  const { locale } = useLocale();
  const { data: settings } = useUserSettingsQuery();
  const defaultCurrency = (settings?.default_currency ?? "IRR") as CurrencyCode;
  const calendarPref: CalendarPref =
    settings?.calendar_pref ?? (locale === "fa" ? "jalali" : "gregorian");
  const { calendar, locale: dateLocale } = useCalendarConfig(calendarPref);

  const snapshots = sortNewestFirst(asset.valuations ?? []);
  const latest = snapshots[0];

  // Kind badge + neutral glyph (a TYPE label, never a semantic-color state).
  const badge = (() => {
    switch (asset.subtype) {
      case "real_estate":
        return { label: t("assets:kind.realEstate"), Glyph: ApartmentIcon };
      case "vehicle":
        return { label: t("assets:kind.vehicle"), Glyph: DirectionsCarIcon };
      default:
        return { label: t("assets:kind.other"), Glyph: Inventory2Icon };
    }
  })();
  const Glyph = badge.Glyph;

  // Current value = latest snapshot in default_currency (server-computed). Always
  // NEUTRAL; a transiently-unvalued asset degrades to a dash, never a crash.
  const valueText =
    asset.value != null ? formatMoney(asset.value, defaultCurrency, locale) : "—";

  const snapshotDate = (v: ValuationSnapshot): string =>
    apiToDateObject(v.as_of_date, calendar, dateLocale).format("YYYY/MM/DD");

  // Secondary line: "Updated {{relative}}" (latest snapshot's as-of relative
  // time) + the absolute calendar_pref date. Reuses the shared relative-time
  // bucketer (assets namespace) so digits localize the same way as the badge.
  const secondaryLine = (() => {
    if (!latest) return "";
    const bucket = staleRelativeTime(latest.as_of_date, new Date(), t, calendarPref, locale);
    const relative = "relative" in bucket ? bucket.relative : bucket.absolute;
    return `${t("assets:row.updatedRelative", { relative })} · ${snapshotDate(latest)}`;
  })();

  return (
    <Accordion slotProps={{ transition: { unmountOnExit: true } }} sx={{ mb: 1 }}>
      <AccordionSummary expandIcon={<ExpandMoreIcon />}>
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 1,
            width: "100%",
            flexWrap: "wrap",
          }}
        >
          {/* Logical start: neutral kind badge + glyph + name + secondary. */}
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, minWidth: 0 }}>
            <Chip
              variant="outlined"
              size="small"
              icon={<Glyph fontSize="small" />}
              label={badge.label}
            />
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="h6" noWrap>
                {asset.name}
              </Typography>
              <Typography variant="body2" color="text.secondary" noWrap>
                {secondaryLine}
              </Typography>
            </Box>
          </Box>

          {/* Logical end: NEUTRAL current value + optional stale badge + the
              primary Update-valuation action + neutral Edit/Delete. Each action
              stops propagation so it never toggles the accordion. */}
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, flexShrink: 0, flexWrap: "wrap" }}>
            <Typography variant="body1" color="text.primary">
              {valueText}
            </Typography>
            {asset.is_stale && (
              <StalePriceBadge
                lastSuccessfulFetchAt={asset.last_successful_fetch_at}
                isStale={asset.is_stale}
              />
            )}
            <Button
              variant="outlined"
              color="primary"
              size="small"
              onClick={(e) => {
                e.stopPropagation();
                onUpdateValuation(asset);
              }}
            >
              {t("assets:updateValuation")}
            </Button>
            <Tooltip title={t("transactions:editTooltip")}>
              <IconButton
                aria-label={t("transactions:editTooltip")}
                sx={{ width: 44, height: 44 }}
                onClick={(e) => {
                  e.stopPropagation();
                  onEdit(asset);
                }}
              >
                <EditIcon />
              </IconButton>
            </Tooltip>
            {/* Neutral trash -- a manual delete is confirm-gated (no Destructive-red). */}
            <Tooltip title={t("transactions:deleteTooltip")}>
              <IconButton
                aria-label={t("transactions:deleteTooltip")}
                sx={{ width: 44, height: 44 }}
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(asset);
                }}
              >
                <DeleteOutlinedIcon />
              </IconButton>
            </Tooltip>
          </Box>
        </Box>
      </AccordionSummary>

      {/* Expanded: the append-only, READ-ONLY, newest-first valuation history.
          The first (latest) row carries the neutral "Current" chip. There is NO
          per-snapshot edit/delete -- the history is an immutable audit trail. */}
      <AccordionDetails>
        {snapshots.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            {t("assets:history.empty")}
          </Typography>
        ) : (
          <List disablePadding>
            {snapshots.map((v, i) => (
              <ListItem key={v.id} disablePadding sx={{ mb: 1 }}>
                <Paper variant="outlined" sx={{ width: "100%", p: 1.5 }}>
                  <Box sx={{ minWidth: 0 }}>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                      <Typography variant="body1">
                        {formatMoney(v.value, (v.currency || "IRR") as CurrencyCode, locale)}
                      </Typography>
                      {i === 0 && (
                        <Chip variant="outlined" size="small" label={t("assets:history.current")} />
                      )}
                    </Box>
                    <Typography variant="body2" color="text.secondary" noWrap>
                      {v.note ? `${snapshotDate(v)} · ${v.note}` : snapshotDate(v)}
                    </Typography>
                  </Box>
                </Paper>
              </ListItem>
            ))}
          </List>
        )}
      </AccordionDetails>
    </Accordion>
  );
}
