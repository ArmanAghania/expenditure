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

// AlmanacGallery — the DEV-ONLY /dev/almanac specimen sheet (D-07). A standing visual
// reference for the whole v1.1 milestone: the almanac palette, the three self-hosted faces,
// the 5-variant type ramp, the `leaf` gold hairline, and each motion helper (settle/draw/
// stagger) with a reduced-motion toggle that exercises the FINAL-STATE guard path.
//
// It is guarded by `import.meta.env.DEV` + lazy() in Router.tsx, so Vite statically drops the
// whole chunk (this component name) from the production bundle. No production copy, no auth
// surface — it is intentionally NOT ProtectedRoute-wrapped (13-RESEARCH Pattern 7 / T-13-12).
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

export default function AlmanacGallery() {
  const theme = useTheme();
  const { locale, setLocale } = useLocale();
  const scope = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLSpanElement>(null);
  const [reduced, setReduced] = useState(false);
  const [replayKey, setReplayKey] = useState(0);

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

      {/* Keep the gsap import referenced for the barrel side effect / plugin registration. */}
      <Typography variant="microLabel" color="text.disabled" sx={{ display: "block", mt: 4 }}>
        gsap {gsap.version}
      </Typography>
    </Container>
  );
}
