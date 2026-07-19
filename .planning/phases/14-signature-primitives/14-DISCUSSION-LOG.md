# Phase 14: Signature primitives - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-07-19
**Phase:** 14-signature-primitives
**Areas discussed:** Primitive home + API, UICO-03 chart scope, YearWheel a11y + interaction, StatFigure count-up API

> Note: the visual/interaction contract was already locked upstream in the APPROVED `14-UI-SPEC.md`
> (+ `ALMANAC-DESIGN-SYSTEM.md` and the Phase-13 foundation). Discussion covered only the
> *implementation* decisions those docs left open.

---

## Primitive home + API

| Option | Description | Selected |
|--------|-------------|----------|
| New almanac/ dir, generic | Dedicated `frontend/src/components/almanac/` (peer of theme/ + motion/), generic data-agnostic presentational primitives with clean props; Phases 15–18 compose them. | ✓ |
| Extend features/shared/ | Put primitives alongside existing shared feature dialogs. | |
| Almanac-specific wrappers | Less-generic, opinionated components pre-wired to data shapes. | |

**User's choice:** New `components/almanac/` dir, generic presentational primitives
**Notes:** Signals the design-system layer, distinct from feature-coupled `features/shared/`; colocated unit test + `/dev/almanac` demo per primitive.

---

## UICO-03 chart scope

| Option | Description | Selected |
|--------|-------------|----------|
| Reusable config/wrapper + demo | Ink-line as a shared x-charts config/wrapper + `/dev/almanac` demo ONLY; live Trend.tsx/PredictedVsActualCard/forecast untouched (adopt in Ph15+). | ✓ |
| Restyle chart components in place | Apply ink-line to the existing chart-bearing screen components now. | |

**User's choice:** Reusable config/wrapper + demo only
**Notes:** Editing the live chart components would be a screen re-skin this phase forbids; reuse existing data paths, no new chart dep.

---

## YearWheel a11y + interaction

| Option | Description | Selected |
|--------|-------------|----------|
| Table always in DOM + visible toggle | 12×{income,spend,net} table always rendered (sr-only when wheel shows) + SVG role=img/aria summary + visible wheel↔table toggle; per-spoke keyboard-focusable with aria-label. | ✓ |
| Visible toggle only | Table renders only on toggle; SR relies on the wheel's aria summary otherwise. | |
| Stack wheel + table (no toggle) | Always render both stacked. | |

**User's choice:** Table always in DOM + visible toggle
**Notes:** Strongest radial a11y (ui-ux-pro-max radial guidance); table is the accessible source of truth; figures formatMoney + Persian digits + tabular-nums; RTL-mirrored.

---

## StatFigure count-up API

| Option | Description | Selected |
|--------|-------------|----------|
| Opt-in per instance | `countUp`/`animate` prop, default OFF/static; only the hero sets it true; settle + reduced-motion guard. | ✓ |
| Always-on | Every StatFigure counts up on mount. | |

**User's choice:** Opt-in per instance
**Notes:** Structurally enforces the locked "count-up = hero figure only, once per screen" rule; animated value is a display-only proxy, true figure stays a formatMoney Decimal string.

---

## Claude's Discretion

- Exact prop names/signatures; YearWheel SVG geometry math; the shared x-charts theme object shape; `/dev/almanac` gallery layout for the new demos.
- Whether almanac Card/Button/Chip/Dialog are new thin wrappers vs documented usages of the already-themed MUI components (Button variant rules from UI-SPEC D-14-01 are locked either way).

## Deferred Ideas

- Wiring the YearWheel / ink-line charts to live data + into real screens → Phase 15+.
- Real per-screen product copy → Phases 15–18.
- Restyling Trend.tsx/PredictedVsActualCard/forecast in place → the screens' re-skin phases.
- Light "ivory paper" theme variant → v1.1 stretch, out of scope.
