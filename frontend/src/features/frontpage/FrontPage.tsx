import { useRef } from "react";
import {
  Alert,
  Box,
  CircularProgress,
  Container,
  Stack,
  Typography,
  useTheme,
} from "@mui/material";
import AccountBalanceWallet from "@mui/icons-material/AccountBalanceWallet";
import { useTranslation } from "react-i18next";
import { Masthead } from "../../components/almanac";
import { useGSAP, draw, prefersReducedMotion } from "../../motion";
import { useNetWorthQuery, useNetWorthTrendQuery, type TrendRange } from "../../lib/api/useNetWorth";
import { useYearWheelQuery } from "../../lib/api/useYearWheel";
import { useUpcomingQuery } from "../../lib/api/useUpcoming";
import { useUserSettingsQuery } from "../../lib/api/useUserSettings";
import { apiToDateObject } from "../../lib/date/apiDate";
import { useCalendarConfig, type CalendarPref } from "../../lib/date/dateAdapter";
import { useLocale } from "../locale/LocaleProvider";
import { ExportButton } from "../networth/ExportButton";
import { Headline } from "./Headline";
import { YearWheelSection } from "./YearWheelSection";
import { LedgerBand } from "./LedgerBand";
import { DueBand } from "./DueBand";
import { PullQuote } from "./PullQuote";
import { periodDelta, selectContributors } from "./movers";
import { selectInsight } from "./insight";

// FrontPage (UISC-01, 15-UI-SPEC §Front-Page Composition) -- the flagship merged almanac front
// page. It COMPOSES the shipped Phase-14 primitive (Masthead) + the four built sections (Headline,
// YearWheelSection, LedgerBand, DueBand) + the conditional PullQuote into the editorial reading
// order, OWNS every data hook + the derived movers/insight selectors, and wires the ONE
// orchestrated load sequence with a hard reduced-motion final-state guard.
//
// Reading order (mirrors under RTL via logical props + theme.direction): Masthead (A) → headline
// block (B/C/D) → YearWheel feature (E) → composition ledger + ink-line trend (F/G) → due/status
// band (H) → conditional pull-quote (I). Gold hairline (`leaf`) band-rules separate the bands.
//
// The ONE orchestrated load sequence (15-UI-SPEC §Orchestrated Load Sequence): the primitives
// self-run their own reduced-motion-guarded phases in mount order — headline `settle` count-up
// (StatFigure via Headline.countUp — the ONLY count-up on the page), YearWheel petal `draw`, and
// ledger-row `stagger` (LedgerTable) — while THIS page owns the third phase: the gold underline/
// hairline `leaf` band-rules sweep in via `draw({ direction })` from the logical start. The guard
// is call-time (`prefersReducedMotion()`): reduced-motion renders the IDENTICAL final state — the
// same net worth, wheel, ledger, and trend — with zero animation (the count-up is suppressed by
// the `reducedMotion` prop, and `draw` snaps the rules to fully-drawn).
//
// Money is never re-computed here: every figure stays the server's Decimal string, re-typeset via
// each section's `formatMoney`; the ONLY client arithmetic is the decimal-exact movers/insight
// selectors (BigInt-backed, never Number()). No new hex / type / spacing token; no new dependency.

// The trend range feeding both the ink-line chart (element G) and the period-delta mover/lede.
// Fixed to the full history on the front page (the range toggle lives on no merged surface here).
const TREND_RANGE: TrendRange = "all";

// A zero contribution as a STRING (never numeric coercion) — mirrors NetWorthPage/LedgerBand.
// A NULL amount is NOT a zero: it is unconvertible-but-present (missing FX pivot, CR-01), so it
// counts as real data (the headline still renders, showing an em-dash), never "nothing to show".
function isZeroAmount(amount: string | null): boolean {
  return amount != null && /^[+-]?0*(\.0*)?$/.test(amount.trim());
}

export function FrontPage() {
  const theme = useTheme();
  const { locale } = useLocale();
  const { t } = useTranslation(["frontpage", "networth", "common"]);
  const scope = useRef<HTMLDivElement>(null);

  // Call-time reduced-motion read (mandatory hard guard): drives the headline count-up suppression
  // and mirrors the `draw` guard in the timeline below. Read at render so an OS/toggle change is
  // honored on the next render (13-RESEARCH Pitfall 4).
  const reducedMotion = prefersReducedMotion();

  // --- Owned data hooks ------------------------------------------------------
  const { data: net, isLoading: nwLoading, isError: nwError } = useNetWorthQuery();
  const { data: trend, isError: trendIsError } = useNetWorthTrendQuery(TREND_RANGE);
  const { data: yearWheel, isError: ywIsError } = useYearWheelQuery();
  const { data: upcoming, isError: upcomingIsError } = useUpcomingQuery();
  const { data: settings } = useUserSettingsQuery();

  const defaultCurrency = net?.default_currency ?? settings?.default_currency ?? "IRR";

  // Jalali dateline (D-06): today formatted in the user's calendar pref at the display boundary.
  const calendarPref: CalendarPref =
    settings?.calendar_pref ?? (locale === "fa" ? "jalali" : "gregorian");
  const { calendar, locale: dateLocale } = useCalendarConfig(calendarPref);
  const todayIso = new Date().toISOString().slice(0, 10);
  const dateline = apiToDateObject(todayIso, calendar, dateLocale).format("MMMM YYYY");

  // --- Derived selectors (the only client-side money arithmetic; decimal-exact) --------------
  const delta = periodDelta(trend?.points ?? []);
  const contributors = net ? selectContributors(net.breakdown) : [];
  const insight = selectInsight({ yearWheel, periodDelta: delta });

  // Net-worth readiness: the headline + composition ledger both depend on this feed.
  const nwReady = !nwLoading && !nwError && net != null;
  // Empty = nothing to aggregate (no accounts and no assets): every breakdown component is exactly
  // zero (STRING guard) or the breakdown is absent. A real 0 total WITH data renders the headline.
  const nwEmpty = nwReady && !net!.breakdown.some((r) => !isZeroAmount(r.amount));
  const showNetWorth = nwReady && !nwEmpty;

  // The ONE orchestrated load sequence's page-owned phase: sweep the gold hairline band-rules from
  // the logical start (mirrors under RTL). `draw` self-guards reduced-motion → snaps to fully drawn.
  useGSAP(
    () => {
      draw(".frontpage-rule", { direction: theme.direction });
    },
    { scope, dependencies: [theme.direction, showNetWorth, nwEmpty, yearWheel, upcoming] },
  );

  // The gold hairline (`leaf`) rule that separates editorial bands (a structural device from the
  // LOCKED doc). Full-width; the sequence sweeps it via scaleX from the logical start.
  const bandRule = (
    <Box
      className="frontpage-rule"
      sx={{ height: "1px", width: "100%", backgroundColor: "leaf.main" }}
    />
  );

  // The net-worth region (headline B/C/D) with its per-hook states — re-skinned but behaviorally
  // identical to the retired NetWorthPage: loading spinner, generic error Alert, first-run empty.
  const headlineRegion = (() => {
    if (nwLoading) {
      return (
        <Box sx={{ display: "flex", justifyContent: "center", py: 6 }}>
          <CircularProgress aria-label={t("networth:loading")} />
        </Box>
      );
    }
    if (nwError || net == null) {
      return <Alert severity="error">{t("common:genericError")}</Alert>;
    }
    if (nwEmpty) {
      return (
        <Box sx={{ textAlign: "center", py: 6 }} data-testid="frontpage-empty">
          <AccountBalanceWallet sx={{ fontSize: 48, color: "text.secondary" }} aria-hidden />
          <Typography variant="h6" sx={{ mt: 1 }}>
            {t("networth:empty.heading")}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            {t("networth:empty.body")}
          </Typography>
        </Box>
      );
    }
    return (
      <Headline
        total={net.total}
        defaultCurrency={net.default_currency}
        isStale={net.is_stale}
        lastFetch={net.last_successful_fetch_at}
        delta={delta}
        contributors={contributors}
        reducedMotion={reducedMotion}
      />
    );
  })();

  return (
    <Container ref={scope} maxWidth="lg" sx={{ py: 4 }}>
      <Stack spacing={5}>
        {/* A — Masthead: editorial identity band + Jalali dateline + the synchronous Export action
            (EXPORT-01, preserved from the retired NetWorthPage). Its own gold rule sweeps in. */}
        <Masthead
          title={t("frontpage:masthead.title")}
          dateline={dateline}
          action={<ExportButton />}
        />

        {bandRule}

        {/* B/C/D — the dominant headline block (hero figure + drop-cap lede + movers), state-aware. */}
        {headlineRegion}

        {bandRule}

        {/* E — the signature YearWheel feature (self-degrades to its a11y table on any null/error). */}
        <YearWheelSection data={yearWheel} isError={ywIsError} />

        {/* F/G — the composition ledger + ink-line trend, only once the net-worth feed is ready. */}
        {showNetWorth && (
          <>
            {bandRule}
            <LedgerBand
              breakdown={net!.breakdown}
              defaultCurrency={defaultCurrency}
              trend={trend}
              trendIsError={trendIsError}
            />
          </>
        )}

        {bandRule}

        {/* H — the due/status band (upcoming/overdue Stamps + expected strip + quick actions). */}
        <DueBand upcoming={upcoming} isError={upcomingIsError} />

        {/* I — the conditional editorial pull-quote (renders nothing when no genuine insight). */}
        <PullQuote insight={insight} />
      </Stack>
    </Container>
  );
}
