import { useRef, useState } from "react";
import {
  Box,
  Button,
  Container,
  Divider,
  FormControlLabel,
  Paper,
  Stack,
  Switch,
  Typography,
} from "@mui/material";
import { useTheme } from "@mui/material/styles";
import { gsap, useGSAP, settle, draw, stagger } from "../../motion";
import { useLocale } from "../../features/locale/LocaleProvider";
import { formatMoney, type CurrencyCode } from "../../lib/money/formatMoney";
import { toPersianDigits } from "../../lib/date/persianDigits";
// The phase's primitives, imported through the single barrel surface (components/almanac/index.ts)
// — this is exactly how Phases 15–18 will compose them, so the gallery doubles as an import-surface
// smoke test. Every demo below is presentational: it feeds Decimal STRINGS + placeholder i18n copy,
// mutates no data, and adds no auth/production surface (the route stays DEV-guarded in Router.tsx).
import {
  StatFigure,
  Masthead,
  Stamp,
  type StampTone,
  LedgerTable,
  type LedgerColumn,
  type LedgerEntry,
  DestructiveConfirmDialog,
  YearWheel,
  InkLineChart,
} from "../../components/almanac";

// AlmanacGallery — the DEV-ONLY /dev/almanac specimen sheet (D-07). A standing visual
// reference for the whole v1.1 milestone: the almanac palette, the three self-hosted faces,
// the 5-variant type ramp, the `leaf` gold hairline, and each motion helper (settle/draw/
// stagger) with a reduced-motion toggle that exercises the FINAL-STATE guard path.
//
// It is guarded by `import.meta.env.DEV` + lazy() in Router.tsx, so Vite statically drops the
// whole chunk (this component name) from the production bundle. No production copy, no auth
// surface — it is intentionally left without any auth/route-guard wrapper (13-RESEARCH Pattern 7 / T-13-12).
//
// Every figure re-typesets through formatMoney / toPersianDigits — this phase re-typesets,
// never re-computes. The settle demo animates a DISPLAY-ONLY numeric proxy; the true figure
// stays the formatMoney Decimal string beneath it (CLAUDE.md money contract).

// Hero figure — a Decimal STRING (never a JS number). settle counts a display proxy up to it.
const HERO_DECIMAL = "1250000";
const HERO_TARGET = 1_250_000; // display-only numeric proxy target for the count-up

// A mixed figure column proving tabular alignment in both locales.
const FIGURES: { value: string; currency: CurrencyCode }[] = [
  { value: "1250000", currency: "IRR" },
  { value: "42.10", currency: "USD" },
  { value: "8500.75", currency: "EUR" },
  { value: "12.345", currency: "XAU" },
  { value: "-999.05", currency: "USD" },
];

// Stamp tones with their UI-SPEC bilingual copy (Copywriting §256-259). One demo per tone.
const STAMPS: { tone: StampTone; en: string; fa: string }[] = [
  { tone: "due", en: "DUE", fa: "سررسید" },
  { tone: "overdue", en: "OVERDUE", fa: "معوق" },
  { tone: "bounced", en: "BOUNCED", fa: "برگشتی" },
  { tone: "paid", en: "PAID", fa: "پرداخت‌شده" },
  { tone: "neutral", en: "DRAFT", fa: "پیش‌نویس" },
];

// 12 monthly Decimal-STRING figures (index 0 = فروردین … 11 = اسفند) for the YearWheel demo.
const YW_INCOME = [
  "12000000", "12500000", "13000000", "12800000", "14000000", "15000000",
  "14500000", "16000000", "15500000", "17000000", "16500000", "18000000",
];
const YW_SPEND = [
  "9000000", "9500000", "11000000", "10000000", "10500000", "12000000",
  "11500000", "13000000", "12500000", "14000000", "13500000", "15000000",
];

// Ink-line demo series — geometry Numbers ONLY (a null would be a GAP, never a false 0). The
// valueFormatter re-typesets each point through formatMoney at the caller (never re-computes).
const TREND_DATA: (number | null)[] = [
  980000, 1020000, 1005000, 1080000, 1120000, 1180000, 1250000,
];

export default function AlmanacGallery() {
  const theme = useTheme();
  const { locale, setLocale } = useLocale();
  const scope = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLSpanElement>(null);
  const [reduced, setReduced] = useState(false);
  const [replayKey, setReplayKey] = useState(0);
  // Local demo controls for the primitive specimens (all presentational, mutate no data).
  const [dialogOpen, setDialogOpen] = useState(false);
  const [ledgerState, setLedgerState] = useState<"data" | "empty" | "loading">("data");

  const t = (en: string, fa: string) => (locale === "fa" ? fa : en);

  // Ledger demo rows — Decimal STRINGS + display-geometry mini-bar fractions (never money math).
  const ledgerColumns: LedgerColumn[] = [
    { label: t("Entry", "ثبت") },
    { label: t("Amount", "مبلغ"), align: "end" },
  ];
  const ledgerRows: LedgerEntry[] = [
    { label: t("Salary", "حقوق"), figure: "45000000", currency: "IRR", emphasis: "gold", miniBar: { fraction: 1, tone: "gold" } },
    { label: t("Groceries", "خواروبار"), figure: "6200000", currency: "IRR", miniBar: { fraction: 0.42, tone: "turq" } },
    { label: t("Rent", "اجاره"), figure: "18000000", currency: "IRR", miniBar: { fraction: 0.8, tone: "turq" } },
    { label: t("Gold coin", "سکه"), figure: "2.5", currency: "XAU", emphasis: "gold", miniBar: { fraction: 0.15, tone: "gold" } },
  ];
  const ledgerTotal: LedgerEntry = {
    label: t("Net", "خالص"),
    figure: "20800000",
    currency: "IRR",
    emphasis: "gold",
  };

  // Palette swatches straight off the live theme (proves the tokens resolved app-wide).
  const swatches: { name: string; value: string }[] = [
    { name: "ink", value: theme.palette.background.default },
    { name: "panel", value: theme.palette.background.paper },
    { name: "gold", value: theme.palette.gold.main },
    { name: "gold-deep", value: theme.palette.gold.dark },
    { name: "turq", value: theme.palette.turq.main },
    { name: "grow", value: theme.palette.grow.main },
    { name: "garnet", value: theme.palette.error.main },
    { name: "ivory", value: theme.palette.text.primary },
    { name: "muted", value: theme.palette.text.secondary },
    { name: "faint", value: theme.palette.text.disabled },
    { name: "leaf", value: theme.palette.leaf.main },
  ];

  // Run all three helpers on mount + on replay/toggle. The reduced-motion switch drives the
  // guard by overriding window.matchMedia ONLY for the reduce query, ONLY across the
  // synchronous helper calls (the guard reads matchMedia at CALL time), then restores it —
  // demonstrating that a runtime preference flip is honored (13-RESEARCH Pitfall 4).
  useGSAP(
    () => {
      const original = window.matchMedia;
      window.matchMedia = ((query: string) =>
        query.includes("reduce")
          ? ({
              matches: reduced,
              media: query,
              onchange: null,
              addListener: () => {},
              removeListener: () => {},
              addEventListener: () => {},
              removeEventListener: () => {},
              dispatchEvent: () => false,
            } as unknown as MediaQueryList)
          : original.call(window, query)) as typeof window.matchMedia;
      try {
        settle(HERO_TARGET, (v) => {
          if (heroRef.current) {
            heroRef.current.textContent =
              locale === "fa"
                ? toPersianDigits(Math.round(v).toLocaleString("en-US"))
                : Math.round(v).toLocaleString("en-US");
          }
        });
        draw(".demo-underline", { direction: theme.direction });
        stagger(".demo-row");
      } finally {
        window.matchMedia = original;
      }
    },
    { scope, dependencies: [replayKey, reduced, locale] },
  );

  return (
    <Container ref={scope} maxWidth="md" sx={{ py: 6 }}>
      <Typography variant="h3" gutterBottom>
        Almanac specimen
      </Typography>
      <Typography variant="body1" color="text.secondary" sx={{ mb: 4 }}>
        DEV-only design-system reference (/dev/almanac). Tree-shaken from production.
      </Typography>

      {/* Controls */}
      <Stack direction="row" spacing={2} sx={{ mb: 4, flexWrap: "wrap", alignItems: "center" }}>
        <FormControlLabel
          control={
            <Switch
              checked={reduced}
              onChange={(e) => setReduced(e.target.checked)}
            />
          }
          label="Reduced motion (final-state)"
        />
        <Button variant="outlined" onClick={() => setReplayKey((k) => k + 1)}>
          Replay motion
        </Button>
        <Button variant="outlined" onClick={() => setLocale(locale === "fa" ? "en" : "fa")}>
          Locale: {locale.toUpperCase()} (toggle RTL)
        </Button>
      </Stack>

      {/* Palette */}
      <Typography variant="sectionHeading" gutterBottom>
        Palette
      </Typography>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(120px, 1fr))",
          gap: 2,
          mb: 5,
        }}
      >
        {swatches.map((s) => (
          <Paper key={s.name} sx={{ overflow: "hidden" }}>
            <Box sx={{ height: 56, backgroundColor: s.value }} />
            <Box sx={{ px: 1.5, py: 1 }}>
              <Typography variant="microLabel" sx={{ display: "block" }}>
                {s.name}
              </Typography>
              <Typography className="figure" variant="body2" color="text.secondary">
                {s.value}
              </Typography>
            </Box>
          </Paper>
        ))}
      </Box>

      {/* Type ramp — the five theme variants */}
      <Typography variant="sectionHeading" gutterBottom>
        Type scale
      </Typography>
      <Stack spacing={1.5} sx={{ mb: 5 }}>
        <Typography variant="microLabel">microLabel — mono, tracked, uppercase</Typography>
        <Typography variant="body1">body — Vazirmatn / body sans, 16px</Typography>
        <Typography variant="subtitle1">subtitle — lead-in, 20px</Typography>
        <Typography variant="sectionHeading">sectionHeading — Playfair serif, 24px</Typography>
        <Typography variant="headlineFigure">headlineFigure</Typography>
      </Stack>

      {/* Leaf hairline treatment */}
      <Typography variant="sectionHeading" gutterBottom>
        Leaf hairline
      </Typography>
      <Paper sx={{ p: 3, mb: 2 }}>
        <Typography variant="body1">
          Flat surface differentiated by the ink→panel value step + a gold `leaf` hairline
          border, not a heavy drop-shadow.
        </Typography>
        <Divider sx={{ my: 2 }} />
        <Typography variant="body2" color="text.secondary">
          Divider above uses the same `leaf` token.
        </Typography>
      </Paper>
      <Box sx={{ mb: 5 }}>
        {/* Gold section-underline sweep — draw() mirrors its origin under RTL. */}
        <Typography variant="sectionHeading">Underlined heading</Typography>
        <Box
          className="demo-underline"
          sx={{ height: 3, width: 220, backgroundColor: theme.palette.gold.main, mt: 0.5 }}
        />
      </Box>

      {/* Mixed EN/FA figure column — tabular alignment + ligatures-off check */}
      <Typography variant="sectionHeading" gutterBottom>
        Figures (tabular, both locales)
      </Typography>
      <Paper sx={{ p: 2, mb: 5 }}>
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 1,
            textAlign: "end",
          }}
        >
          {FIGURES.map((f) => (
            <Box key={`${f.currency}-${f.value}`} sx={{ display: "contents" }}>
              <Typography className="figure">{formatMoney(f.value, f.currency, "en")}</Typography>
              <Typography className="figure">{formatMoney(f.value, f.currency, "fa")}</Typography>
            </Box>
          ))}
        </Box>
        <Divider sx={{ my: 2 }} />
        <Typography className="figure" variant="body2">
          digits: 0123456789 / {toPersianDigits("0123456789")}
        </Typography>
        <Typography className="figure" variant="body2">
          ligature check (must NOT fuse): 1 -&gt; 2 != 3 &gt;= 4
        </Typography>
      </Paper>

      {/* Motion: settle (hero count-up) */}
      <Typography variant="sectionHeading" gutterBottom>
        Motion — settle (hero count-up)
      </Typography>
      <Paper sx={{ p: 3, mb: 3 }}>
        <Typography variant="microLabel" gutterBottom sx={{ display: "block" }}>
          display proxy (count-up)
        </Typography>
        <Typography variant="headlineFigure" className="figure" component="p">
          <span ref={heroRef}>{HERO_TARGET.toLocaleString("en-US")}</span>
        </Typography>
        <Typography variant="body2" color="text.secondary">
          true figure (formatMoney Decimal string):{" "}
          <span className="figure">{formatMoney(HERO_DECIMAL, "IRR", locale)}</span>
        </Typography>
      </Paper>

      {/* Motion: stagger (row reveal) */}
      <Typography variant="sectionHeading" gutterBottom>
        Motion — stagger (row reveal)
      </Typography>
      <Paper sx={{ p: 2 }}>
        <Stack spacing={1}>
          {["Groceries", "Rent", "Salary", "Gold", "Cheque due"].map((row) => (
            <Box
              key={row}
              className="demo-row"
              sx={{ display: "flex", justifyContent: "space-between", py: 0.5 }}
            >
              <Typography variant="body2">{row}</Typography>
              <Typography className="figure" variant="body2">
                {formatMoney("1250.00", "USD", locale)}
              </Typography>
            </Box>
          ))}
        </Stack>
      </Paper>

      <Divider sx={{ my: 5 }} />
      <Typography variant="h4" gutterBottom>
        Primitives (UICO-01/02/03)
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 4 }}>
        Every phase-14 primitive, imported through the components/almanac barrel. Toggle Locale
        for EN↔FA + RTL, Replay to re-run count-up/petal draws, Reduced motion for final-state.
      </Typography>

      {/* StatFigure — one count-up hero (D-04 opt-in) + one static. Replay remounts the hero. */}
      <Typography variant="sectionHeading" gutterBottom>
        StatFigure — headline figure (count-up opt-in)
      </Typography>
      <Paper sx={{ p: 3, mb: 5 }}>
        <Stack direction="row" spacing={6} sx={{ flexWrap: "wrap" }}>
          <StatFigure
            key={`stat-hero-${replayKey}`}
            label={t("Net worth (count-up)", "دارایی خالص (شمارش)")}
            value="1250000"
            currency="IRR"
            emphasis="gold"
            countUp
            delta={{ value: t("+2.4%", "+۲٫۴٪"), direction: "up" }}
          />
          <StatFigure
            label={t("This month (static)", "این ماه (ثابت)")}
            value="8500.75"
            currency="EUR"
            delta={{ value: t("-1.1%", "-۱٫۱٪"), direction: "down" }}
          />
        </Stack>
      </Paper>

      {/* Masthead — editorial identity band; the gold rule sweeps via draw() (mirrors under RTL). */}
      <Typography variant="sectionHeading" gutterBottom>
        Masthead — editorial identity band
      </Typography>
      <Paper sx={{ p: 3, mb: 5 }}>
        <Masthead
          key={`masthead-${replayKey}-${locale}`}
          title={t("The Ledger Almanac", "دفترچهٔ مالی")}
          eyebrow={t("Summer", "تابستان")}
          dateline={t("Mordad 1404", "مرداد ۱۴۰۴")}
          action={
            <Button variant="outlined" size="small">
              {t("Add entry", "افزودن")}
            </Button>
          }
        />
      </Paper>

      {/* Stamp — one per semantic tone with UI-SPEC bilingual copy (color + label IS the message). */}
      <Typography variant="sectionHeading" gutterBottom>
        Stamp — cheque/status callout (per tone)
      </Typography>
      <Paper sx={{ p: 3, mb: 5 }}>
        <Stack direction="row" spacing={2} sx={{ flexWrap: "wrap", alignItems: "center" }}>
          {STAMPS.map((s) => (
            <Stamp key={s.tone} tone={s.tone} label={t(s.en, s.fa)} />
          ))}
        </Stack>
      </Paper>

      {/* LedgerTable — populated (gold total row + mini-bars) with a state switch for empty/loading. */}
      <Typography variant="sectionHeading" gutterBottom>
        LedgerTable — dense data column
      </Typography>
      <Stack direction="row" spacing={1.5} sx={{ mb: 2, flexWrap: "wrap" }}>
        {(["data", "empty", "loading"] as const).map((s) => (
          <Button
            key={s}
            size="small"
            variant={ledgerState === s ? "contained" : "outlined"}
            onClick={() => setLedgerState(s)}
          >
            {s}
          </Button>
        ))}
      </Stack>
      <Paper sx={{ p: 3, mb: 5 }}>
        <LedgerTable
          key={`ledger-${ledgerState}-${locale}`}
          columns={ledgerColumns}
          rows={ledgerState === "data" ? ledgerRows : []}
          totalRow={ledgerState === "data" ? ledgerTotal : undefined}
          showMiniBars
          loading={ledgerState === "loading"}
          loadingLabel={t("Loading entries", "در حال بارگذاری")}
          emptyHeading={t("No entries yet", "هنوز ثبتی نیست")}
          emptyBody={t("Add your first entry to begin.", "برای شروع نخستین ثبت را اضافه کنید.")}
        />
      </Paper>

      {/* DestructiveConfirmDialog — a button opens the garnet dialog (placeholder copy, no mutation). */}
      <Typography variant="sectionHeading" gutterBottom>
        DestructiveConfirmDialog — garnet confirm
      </Typography>
      <Paper sx={{ p: 3, mb: 5 }}>
        <Button color="error" variant="contained" onClick={() => setDialogOpen(true)}>
          {t("Delete entry", "حذف ثبت")}
        </Button>
        <DestructiveConfirmDialog
          open={dialogOpen}
          title={t("Delete this entry?", "حذف این ثبت؟")}
          body={t("This can't be undone.", "این عمل قابل بازگشت نیست.")}
          confirmLabel={t("Delete", "حذف")}
          cancelLabel={t("Cancel", "انصراف")}
          onConfirm={() => setDialogOpen(false)}
          onClose={() => setDialogOpen(false)}
        />
      </Paper>

      {/* YearWheel (UICO-02) — the radial Jalali year WITH its always-reachable wheel↔table a11y
          toggle (the built-in Button on the primitive; the mandatory tabular fallback is the
          verification path for the checker/UIQA visual pass). */}
      <Typography variant="sectionHeading" gutterBottom>
        YearWheel — radial Jalali year (wheel↔table toggle)
      </Typography>
      <Paper sx={{ p: 3, mb: 5, display: "flex", justifyContent: "center" }}>
        <YearWheel
          key={`yearwheel-${replayKey}-${locale}`}
          income={YW_INCOME}
          spend={YW_SPEND}
          currentMonth={5}
          currency="IRR"
        />
      </Paper>

      {/* Ink-line chart (UICO-03) — <InkLineChart> composing almanacChartSx + inkLineSeries: ivory
          stroke, leaf hairline grid, the single gold endpoint at the newest point. */}
      <Typography variant="sectionHeading" gutterBottom>
        InkLineChart — net-worth trend treatment
      </Typography>
      <Paper sx={{ p: 3, mb: 5 }}>
        <InkLineChart
          data={TREND_DATA}
          xData={
            locale === "fa"
              ? ["فرو", "ارد", "خرد", "تیر", "مرد", "شهر", "مهر"]
              : ["Far", "Ord", "Kho", "Tir", "Mor", "Sha", "Meh"]
          }
          valueFormatter={(v) => (v == null ? "" : formatMoney(String(v), "IRR", locale))}
        />
      </Paper>

      {/* Keep the gsap import referenced for the barrel side effect / plugin registration. */}
      <Typography variant="microLabel" color="text.disabled" sx={{ display: "block", mt: 4 }}>
        gsap {gsap.version}
      </Typography>
    </Container>
  );
}
