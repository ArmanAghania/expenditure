# Design System — "The Ledger Almanac" (v1.1 direction, LOCKED 2026-07-19)

> The approved visual direction for the Expenditure v1.1 UI/UX overhaul. A **Persian financial almanac**: editorial front-page treatment + an illuminated-manuscript palette + a signature **Jalali year-wheel**. Analytical, but with a subject-specific identity — not a generic fintech dashboard.
>
> **Reference mockup (Net worth / Dashboard front page):** https://claude.ai/code/artifact/d0bfee76-edba-4272-b14b-d6863a26932a
> **Grounded via** the `ui-ux-pro-max` skill (editorial style + luxury navy/gold typography + polar/radial chart guidance). Locked over two rejected directions: a 3-way MUI re-theme comparison, and an animated dark "bento cockpit" (rejected as cliché).

## The idea in one line
Treat the money screen like a beautifully typeset **almanac/gazette**: the number is the headline, the year is a wheel, the data is a ledger column — in lapis, gold leaf, and turquoise.

## Do / Don't
- **Do:** serif display for headline figures; dense typographic data columns with hairline-gold rules; the year-wheel as the signature motif; jewel/manuscript palette; restrained "ink-setting" motion.
- **Don't:** the cream (#F4F1EA) + terracotta AI-editorial cliché; the dark-neon bento-dashboard cliché; count-up on *everything*; accent-rail rounded cards; emoji as icons.

## Palette (jewel / illuminated-manuscript)
Dark-first (a "manuscript at night"); a light "ivory paper" variant is a v1.1 stretch, not required for launch.

| Token | Hex | Role |
|-------|-----|------|
| `ink` | `#0C1330` | Ground (lapis night) |
| `panel` | `#111A3D` | Raised surface |
| `leaf` | `rgba(227,192,106,.22)` | Gold hairline rules / borders |
| `gold` | `#E3C06A` | Primary accent — income, gold assets, headings underline |
| `gold-deep` | `#C99B3F` | Gold pressed/secondary |
| `ivory` | `#F2ECD8` | Primary text |
| `muted` | `#9AA4C6` | Secondary text |
| `faint` | `#5C6690` | Tertiary / season labels |
| `turq` (فیروزه) | `#48C4B0` | Spending / secondary data series |
| `garnet` | `#D06D63` | Liabilities / negative / چک-due stamp |
| `grow` | `#C9D18A` | Positive delta (a gold-green, not a neon green) |

Semantic ≠ accent: gold is the identity accent; positive=`grow`, negative=`garnet`, attention=`gold`. Contrast: verify 4.5:1 for body text on `ink`/`panel` (ivory passes; keep `muted` for non-essential only).

## Typography
Three roles. **Production faces (inline as @font-face, not CDN):**
- **Display / headline figures — a high-contrast serif** (candidate: *Playfair Display* or *Libre Bodoni*; Persian display companion for FA headlines — pair with the existing **Vazirmatn** for Persian body). Serif is the personality; used for the big net-worth figure, section headings, the italic "lede", pull-quotes.
- **Body / UI — a clean humanist sans** (candidate: *Public Sans* or keep the app's existing sans; **Vazirmatn** remains the Persian body face — already in the app).
- **Figures / data — monospace, tabular-nums** (candidate: *JetBrains Mono* / *Fira Code*) for every ledger figure and label; `font-variant-numeric: tabular-nums`.

Scale (indicative): labels 12px (mono, tracked .16–.28em, uppercase), body 16px, sub 20px, section 24px serif, headline figure `clamp(2.6rem,7.5vw,4.4rem)`. Persian digits + Jalali dates via the existing `toPersianDigits`/calendar engine — unchanged.

## Layout & structural devices
- **Editorial asymmetric grid**, not a uniform bento. A dominant front-page figure + lede, a feature (the wheel), then dense ledger columns. Gold hairline rules (`leaf`) as dividers.
- **Drop-cap** on the lede paragraph; **pull-quote** (serif italic) for a monthly insight — used only where the content is genuinely editorial, never as decoration.
- **Ledger tables**: right-aligned tabular figures, hairline rows, a gold `border-top` total row, optional inline mini-bars.
- **Stamp** motif (garnet, rotated) for cheque/status callouts — echoes a چک stamp.

## Signature component — the Jalali Year-Wheel
A radial chart of the financial year: 12 Persian-month spokes around a baseline ring; **income petals grow outward (gold), spending petals inward (turquoise)**; four seasons quartered + labeled (بهار/تابستان/پاییز/زمستان); the current Jalali month is lit brighter + labeled. **Analytical, not decorative** — must ship with an accessible tabular fallback (per the skill's radial-chart guidance) and precise on-hover/aria values. Reusable component: `<YearWheel income[12] spend[12] currentMonth />`.

## Motion ("ink setting on paper" — restrained)
Use **GSAP + `@gsap/react`** (`useGSAP` with scope for auto-cleanup). One orchestrated load sequence, not scattered effects:
- Headline figure **settles** (count-up, cubic ease-out, ~1.4s) — the *only* count-up on the screen.
- Year-wheel petals **draw** outward, small stagger (`~0.03s`, `expo.out`/`back.out` sparingly — no overshoot on data).
- Gold underline + hairline rules **sweep** in; ledger mini-bars fade.
- Hover: subtle lift on interactive cards; range/toggle transitions 150–300ms.
- **`prefers-reduced-motion`: everything renders final-state, no animation.** Mandatory.

## Implementation approach (protect the v1.0 investment)
- **Keep MUI.** This is a **theme + component-restyle + a motion layer**, NOT a re-platform. All RTL (`@mui/stylis-plugin-rtl`), Jalali dates, `toPersianDigits`, `formatMoney` (Decimal), `@mui/x-charts`, and the owner-scoped data layer stay exactly as they are.
- Deliver as: a **new MUI theme** (palette/typography/shape/elevation tokens above), a set of **restyled shared primitives** (Card, Button, Chip, Table, Dialog, StatFigure, LedgerRow, Stamp, Masthead), the **YearWheel** component, an `@mui/x-charts` restyle (trend as an "ink line" with a gold endpoint), and a thin **GSAP motion layer**.
- **One new dependency** expected: `gsap` + `@gsap/react` (the motion layer). Fonts self-hosted (@font-face), no CDN.

## Anti-cliché checklist (from the design skill + this direction)
- [ ] No cream+terracotta; no dark-neon-bento; no purple→blue gradient hero.
- [ ] Serif carries personality (not Inter/Space-Grotesk default); mono for all figures.
- [ ] Motion is one orchestrated sequence + reduced-motion honored; not count-up everywhere.
- [ ] The year-wheel has a real tabular/aria fallback (radial charts fail a11y otherwise).
- [ ] Every figure Decimal/`formatMoney`; points/streaks/percentages are not money-formatted.
- [ ] RTL parity: the whole almanac composes correctly mirrored, Persian digits throughout.
