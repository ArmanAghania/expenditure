import { useRef, useState } from "react";
import { Box, Button, useTheme } from "@mui/material";
import { useGSAP, draw } from "../../motion";
import { formatMoney, type CurrencyCode } from "../../lib/money/formatMoney";
import { useLocale } from "../../features/locale/LocaleProvider";
// CROSS-FEATURE IMPORT (2nd consumer): decimalMath.ts is assets-local and its header notes
// "promote to lib/ if a second feature needs it". YearWheel is that second consumer, but we
// deliberately do NOT relocate the file this phase — moving it would force edits across the
// assets consumers + a re-test of the assets suite (out of scope). Promotion to lib/money/ is
// a documented future refactor; importing cross-feature keeps YearWheel self-contained (14-04).
import { subtractDecimals } from "../../features/assets/decimalMath";

/**
 * YearWheel (UICO-02) — the v1.1 signature primitive: a custom-SVG radial Jalali financial
 * year (12 Persian-month spokes; income petals grow outward gold, spending petals inward turq;
 * 4 labeled season quadrants; the current month lit) WITH the MANDATORY always-in-DOM
 * accessible tabular/aria fallback (LOCKED D-03).
 *
 * Presentational + data-agnostic: income/spend arrive as 12-length Decimal-STRING arrays (index
 * 0 = فروردین … 11 = اسفند); every figure renders through `formatMoney` (Persian digits in fa,
 * `<bdi>`-wrapped, tabular).
 *
 * A11y is the contract, not an afterthought: radial charts grade C for a11y without a real
 * table, so a 12-row {month, income, spend, net} `<table>` is ALWAYS in the DOM — visually
 * hidden via the CLIP technique when the wheel shows (never removed from layout, which would
 * strip it from the accessibility tree — see the anti-pattern note on CLIP_STYLE). The table is
 * the robust source of truth; the focusable spokes + role="img" are the progressive enhancement
 * (14-RESEARCH Pitfall 2). The SVG is fully code-generated from typed numeric props — raw
 * SVG-string injection is never used (XSS trust-boundary gate, T-14-04-01).
 */
export type YearWheelProps = {
  /** 12 monthly income figures, Decimal strings, index 0 = فروردین … 11 = اسفند. */
  income: string[];
  /** 12 monthly spending figures, Decimal strings, same indexing as `income`. */
  spend: string[];
  /**
   * The lit Jalali month. CONVENTION (fixed here): **1-based**, 1 = فروردین … 12 = اسفند
   * (the natural Jalali month number). Internally converted to the 0-based array index
   * `currentMonth - 1`. A consuming screen passing `jMonth` (jdatetime-style 1–12) needs no
   * offset. Out-of-range values simply light no spoke.
   */
  currentMonth: number;
  /** Currency the figures are expressed in; drives `formatMoney` precision. Default IRR. */
  currency?: CurrencyCode;
};

// Persian-month names, index 0 = فروردین … 11 = اسفند (both locales rendered as primitive copy).
const MONTHS_FA = [
  "فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور",
  "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند",
];
const MONTHS_EN = [
  "Farvardin", "Ordibehesht", "Khordad", "Tir", "Mordad", "Shahrivar",
  "Mehr", "Aban", "Azar", "Dey", "Bahman", "Esfand",
];
// Season labels: بهار (months 1–3 / idx 0–2), تابستان (4–6), پاییز (7–9), زمستان (10–12).
const SEASONS_FA = ["بهار", "تابستان", "پاییز", "زمستان"];
const SEASONS_EN = ["Spring", "Summer", "Autumn", "Winter"];

// --- Geometry constants (px, in the 360×360 viewBox) -------------------------------------------
const SIZE = 360;
const CENTER = SIZE / 2; // 180
const R0 = 90; // baseline ring radius
const MAX_PETAL = 70; // px a full-magnitude petal spans from the ring
const PETAL_W = 9; // petal half-width at its base
const DIVIDER_R = 168; // season-divider hairline length from center
const SEASON_LABEL_R = 150; // season-label placement radius
const rad = (deg: number) => (deg * Math.PI) / 180;

/**
 * Spoke i's angle in DEGREES: top (فروردین) at −90°, 30° apart. Under RTL the sign flips
 * (angleDir = −1) so the months read counter-clockwise — the reading direction — WITHOUT a
 * horizontal-mirror transform on the group (which would flip the digits/labels too; the angle
 * sign is the mirror instead, 14-RESEARCH Pitfall 4). Exported pure so the RTL mirroring is
 * unit-testable without rendering SVG geometry.
 */
export function spokeAngleDeg(i: number, direction: "ltr" | "rtl"): number {
  const angleDir = direction === "rtl" ? -1 : 1;
  return -90 + angleDir * i * 30;
}

// The CLIP visually-hidden technique. ANTI-PATTERN (D-03 / 14-RESEARCH): do NOT hide the table
// by removing it from layout — that strips it from the accessibility tree. Instead clip it to a
// 1px box while keeping it rendered. Applied to the table container ONLY while the wheel shows,
// so screen readers always reach the precise per-month figures.
const CLIP_STYLE = {
  position: "absolute" as const,
  width: "1px",
  height: "1px",
  padding: 0,
  margin: "-1px",
  overflow: "hidden",
  clipPath: "inset(50%)",
  whiteSpace: "nowrap" as const,
  border: 0,
};

export function YearWheel({ income, spend, currentMonth, currency = "IRR" }: YearWheelProps) {
  const theme = useTheme();
  const { locale } = useLocale();
  const [view, setView] = useState<"wheel" | "table">("wheel");
  const scope = useRef<HTMLDivElement>(null);

  const isFa = locale === "fa";
  const months = isFa ? MONTHS_FA : MONTHS_EN;
  const seasons = isFa ? SEASONS_FA : SEASONS_EN;
  const direction = theme.direction; // "ltr" | "rtl" — drives the angle-sign flip + the draw sweep
  // 0-based index of the lit spoke (see the currentMonth 1-based convention above).
  const litIndex = currentMonth - 1;
  const litMonth = months[litIndex]; // undefined when currentMonth is out of 1–12 range

  const baseSummary = isFa
    ? "چرخهٔ سال مالی: درآمد و هزینه به تفکیک ماه شمسی"
    : "Financial year wheel: income and spending by Persian month";
  // Name the current ("hot") month in the accessible summary so AT users get the same lit-spoke
  // cue the sighted user gets (14-UI-SPEC copy: "current month" / «ماه جاری»).
  const yearSummary = litMonth
    ? isFa
      ? `${baseSummary} — ماه جاری: ${litMonth}`
      : `${baseSummary} — current month: ${litMonth}`
    : baseSummary;
  const headers = isFa
    ? { month: "ماه", income: "درآمد", spend: "هزینه", net: "خالص" }
    : { month: "Month", income: "Income", spend: "Spending", net: "Net" };
  const toggleLabel = isFa
    ? view === "wheel" ? "نمایش جدول داده‌ها" : "نمایش چرخه"
    : view === "wheel" ? "Show data table" : "Show wheel";

  // Petal magnitude normalization. Number() here is GEOMETRY ONLY — never for a displayed money
  // figure (those always route through formatMoney / subtractDecimals). Normalizing across BOTH
  // series keeps the outward (income) and inward (spend) directions directly comparable.
  const maxVal = Math.max(0, ...income.map(Number), ...spend.map(Number));
  const petalLen = (v: string) => (maxVal === 0 ? 0 : (Number(v) / maxVal) * MAX_PETAL);

  // Per-spoke accessible name: month + precise income/spend (Persian digits in fa via formatMoney).
  const spokeAria = (i: number) => {
    const inc = formatMoney(income[i], currency, locale);
    const sp = formatMoney(spend[i], currency, locale);
    return isFa
      ? `${months[i]}: درآمد ${inc}، هزینه ${sp}`
      : `${months[i]}: income ${inc}, spending ${sp}`;
  };

  // Petals draw() outward on mount (small stagger). draw()'s reduced-motion guard renders the
  // FINAL fully-drawn state statically — a reduced-motion user sees the same petals, no animation
  // (14-RESEARCH Pitfall 3: the rotated-<g> local frame turns draw()'s scaleX into a radial grow).
  useGSAP(
    () => {
      draw(".yw-petal", { direction, stagger: 0.03 });
    },
    { scope, dependencies: [income, spend, direction, view] },
  );

  const fig = (v: string) => (
    <bdi className="figure" style={{ fontVariantNumeric: "tabular-nums" }}>
      {formatMoney(v, currency, locale)}
    </bdi>
  );

  return (
    <Box ref={scope} sx={{ position: "relative", display: "inline-block" }}>
      <Button
        variant="outlined"
        size="small"
        onClick={() => setView((v) => (v === "wheel" ? "table" : "wheel"))}
        sx={{ mb: 1 }}
      >
        {toggleLabel}
      </Button>

      {view === "wheel" && (
        // Fully code-generated SVG (no raw-string injection). role=img + aria-label make the
        // graphic a single labeled image for AT; the always-in-DOM table below carries the detail.
        <svg
          role="img"
          aria-label={yearSummary}
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          width={SIZE}
          height={SIZE}
          style={{ maxWidth: "100%", height: "auto", display: "block" }}
        >
          {/* Baseline ring the petals grow out of / into. */}
          <circle
            cx={CENTER}
            cy={CENTER}
            r={R0}
            fill="none"
            stroke={theme.palette.leaf.main}
            strokeWidth={1}
          />

          {/* Four season-quadrant dividers (leaf hairlines) at the boundaries between seasons. */}
          {[2.5, 5.5, 8.5, 11.5].map((boundary, s) => {
            const a = spokeAngleDeg(boundary, direction);
            return (
              <line
                key={`div-${s}`}
                className="yw-season-divider"
                x1={CENTER}
                y1={CENTER}
                x2={CENTER + DIVIDER_R * Math.cos(rad(a))}
                y2={CENTER + DIVIDER_R * Math.sin(rad(a))}
                stroke={theme.palette.leaf.main}
                strokeWidth={1}
              />
            );
          })}

          {/* Season labels (faint microLabel) at each quarter's mid-angle. Kept UPRIGHT (placed by
              trig, never rotated) so text/digits never mirror under RTL (Pitfall 4). */}
          {seasons.map((season, s) => {
            const center = s * 3 + 1; // season mid month index: 1, 4, 7, 10
            const a = spokeAngleDeg(center, direction);
            return (
              <text
                key={`season-${s}`}
                className="yw-season-label figure"
                x={CENTER + SEASON_LABEL_R * Math.cos(rad(a))}
                y={CENTER + SEASON_LABEL_R * Math.sin(rad(a))}
                textAnchor="middle"
                dominantBaseline="middle"
                fill={theme.palette.text.disabled}
                style={{ fontSize: 11, letterSpacing: "0.12em", textTransform: "uppercase" }}
              >
                {season}
              </text>
            );
          })}

          {/* 12 month labels, UPRIGHT at the ring; the lit month is brighter. */}
          {months.map((month, i) => {
            const a = spokeAngleDeg(i, direction);
            const isLit = i === litIndex;
            return (
              <text
                key={`label-${i}`}
                className="yw-month-label figure"
                x={CENTER + (R0 - 16) * Math.cos(rad(a))}
                y={CENTER + (R0 - 16) * Math.sin(rad(a))}
                textAnchor="middle"
                dominantBaseline="middle"
                fill={isLit ? theme.palette.gold.main : theme.palette.text.secondary}
                style={{ fontSize: 10, opacity: isLit ? 1 : 0.85 }}
              >
                {month}
              </text>
            );
          })}

          {/* Manual :focus-visible outline — SVG sub-element focus rings are browser-inconsistent
              (Pitfall 2); the robust keyboard path remains the always-in-DOM sr-only table below. */}
          <style>{`.yw-spoke:focus-visible { outline: 2px solid ${theme.palette.gold.main}; outline-offset: 2px; }`}</style>

          {/* 12 spokes. Each is a rotated <g>: local +x points along the spoke, the ring point at
              (R0,0). The income petal grows OUTWARD (gold) along local +x, the spend petal INWARD
              (turq) along local −x. In this local frame draw()'s scaleX IS a radial grow-from-ring.
              Each spoke is a real focusable element (tabIndex + role=img + aria-label). */}
          {months.map((_, i) => {
            const a = spokeAngleDeg(i, direction);
            const isLit = i === litIndex;
            const li = petalLen(income[i]);
            const ls = petalLen(spend[i]);
            const incomePts = `${R0},0 ${R0 + li * 0.4},${-PETAL_W} ${R0 + li},0 ${R0 + li * 0.4},${PETAL_W}`;
            const spendPts = `${R0},0 ${R0 - ls * 0.4},${-PETAL_W} ${R0 - ls},0 ${R0 - ls * 0.4},${PETAL_W}`;
            return (
              <g
                key={`spoke-${i}`}
                className={`yw-spoke${isLit ? " yw-lit" : ""}`}
                data-month-index={i}
                tabIndex={0}
                role="img"
                aria-label={spokeAria(i)}
                transform={`translate(${CENTER} ${CENTER}) rotate(${a})`}
                style={{ opacity: isLit ? 1 : 0.78, outline: "none" }}
              >
                <polygon
                  className="yw-petal yw-petal-income"
                  points={incomePts}
                  fill={theme.palette.gold.main}
                  style={{ transformBox: "fill-box", transformOrigin: "left center" }}
                />
                <polygon
                  className="yw-petal yw-petal-spend"
                  points={spendPts}
                  fill={theme.palette.turq.main}
                  style={{ transformBox: "fill-box", transformOrigin: "right center" }}
                />
              </g>
            );
          })}
        </svg>
      )}

      {/* The mandatory always-in-DOM tabular fallback. CLIP-hidden while the wheel shows (never
          removed from layout), fully visible in the table view. The accessible source of truth. */}
      <Box
        component="div"
        data-testid="yw-table-container"
        style={view === "wheel" ? CLIP_STYLE : undefined}
      >
        <table style={{ borderCollapse: "collapse", width: "100%" }}>
          <caption style={{ textAlign: "start" }}>{yearSummary}</caption>
          <thead>
            <tr>
              <th scope="col" style={{ textAlign: "start" }}>{headers.month}</th>
              <th scope="col" style={{ textAlign: "end" }}>{headers.income}</th>
              <th scope="col" style={{ textAlign: "end" }}>{headers.spend}</th>
              <th scope="col" style={{ textAlign: "end" }}>{headers.net}</th>
            </tr>
          </thead>
          <tbody>
            {months.map((month, i) => {
              // net is a Decimal string — subtractDecimals, NEVER Number() on a money figure.
              const net = subtractDecimals(income[i], spend[i]);
              return (
                <tr key={i} data-testid="yw-data-row">
                  <th scope="row" style={{ textAlign: "start", fontWeight: 400 }}>{month}</th>
                  <td style={{ textAlign: "end" }}>{fig(income[i])}</td>
                  <td style={{ textAlign: "end" }}>{fig(spend[i])}</td>
                  <td style={{ textAlign: "end" }}>{fig(net)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Box>
    </Box>
  );
}
