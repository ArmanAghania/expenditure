# Phase 15: Dashboard / Net-worth front page - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-07-20
**Phase:** 15-dashboard-net-worth-front-page
**Areas discussed:** YearWheel data feed, Page structure, Pull-quote, Movers + decimal-delta helper

> Note: the front-page visual/interaction contract was locked upstream in the APPROVED `15-UI-SPEC.md`
> (+ `ALMANAC-DESIGN-SYSTEM.md`). Discussion resolved the 4 Open Questions the UI-SPEC flagged for the planner.

---

## YearWheel data feed

| Option | Description | Selected |
|--------|-------------|----------|
| Build read-only endpoint now | Thin READ-ONLY income[12]/spend[12] aggregation (owner-scoped, server-side currency conversion, composing existing querysets + Phase-10 pivot + predictions Jalali-period). Wheel ships fully wired; adds backend work. | ✓ |
| Ship a11y-table fallback, wire later | Wheel degrades to its accessible 'coming soon' table this phase; feed becomes a follow-up. | |

**User's choice:** Build the read-only endpoint now (Phase 15 becomes full-stack)
**Notes:** NEVER blend currencies client-side (correctness defect — banned); convert server-side on Decimal, degrade to null→em-dash like useNetWorth; a11y table keeps it shippable if the feed degrades; headline/ledger/trend don't depend on it.

---

## Page structure

| Option | Description | Selected |
|--------|-------------|----------|
| One merged front page | Consolidate UpcomingDuePage + NetWorthPage into a single almanac front page (one route); retired route redirects. Matches the single-front-page mockup. | ✓ |
| Two re-skinned routes | Keep both routes, re-skin each; net-worth = front-page core, dashboard keeps upcoming-due focus. | |

**User's choice:** One merged front page (single route)
**Notes:** Retired route redirects (no broken links); final nav-item cleanup coordinated with Phase 18 (shell) — Phase 15 keeps nav coherent but does NOT re-skin the AppBar/nav chrome.

---

## Pull-quote

| Option | Description | Selected |
|--------|-------------|----------|
| Computed insight, else omit | Render the serif-italic pull-quote ONLY with a genuine computed monthly insight (biggest mover / notable forecast delta); omit entirely if none. | ✓ |
| Omit pull-quote this phase | Skip it; editorial insight device waits for a later polish pass. | |

**User's choice:** Computed insight, else omit
**Notes:** Honors the design doc's "used only where genuinely editorial, never decoration"; bilingual/ZWNJ/Persian-digit when it renders a figure.

---

## Movers + decimal-delta helper

| Option | Description | Selected |
|--------|-------------|----------|
| Period move + top contributors, shared helper | Movers = decimal-safe period net-worth move (off the trend) + largest current composition contributors; extract the decimal-delta into a shared lib helper (promote subtractDecimals); ~2–3 movers. | ✓ |
| Leave to executor's discretion | Same shape, but executor picks count + helper location. | |

**User's choice:** Period move + top contributors, shared helper
**Notes:** Never Number()/parseFloat() on IRR magnitudes; promote subtractDecimals from features/assets/decimalMath.ts to lib/money/ (2nd+ consumer: YearWheel net + movers).

---

## Claude's Discretion

- Canonical front-page route path + redirect mechanism; YearWheel endpoint URL/serializer/query-key/caching (mirror useNetWorthQuery/useSpendForecast); exact mover count (2 vs 3) + layout; gold-assay treatment in the composition ledger; merged-page empty-state composition.

## Deferred Ideas

- AppBar/nav re-skin + removing the redundant nav item → Phase 18 (shell).
- Re-skinning Goals/Spend-forecast/Achievements → Phase 16; ledger screens → Phase 17.
- Per-asset history / richer movers → future (no per-asset time series exists).
- Light "ivory paper" theme variant → v1.1 stretch, out of scope.
- Any write path / new product feature on the front page → out of scope (endpoint is strictly read-only).
