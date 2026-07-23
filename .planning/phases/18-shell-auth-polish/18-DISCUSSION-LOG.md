# Phase 18: Shell + auth + polish - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-07-23
**Phase:** 18-shell-auth-polish
**Areas discussed:** Nav pattern, FIX-01 login UX, Light/dark scope, UAT/milestone close

---

## Nav pattern (UISC-04)

| Option | Description | Selected |
|--------|-------------|----------|
| Restyle hamburger as-is | Keep the dropdown-Menu nav, almanac skin only; lowest risk | |
| Persistent left rail | Fixed desktop rail (icon+label) + mobile hamburger drawer; stronger IA, bigger change | ✓ |
| Horizontal masthead nav | Editorial inline horizontal nav; most on-brand, re-lays-out AppBar | |

**User's choice:** Persistent left rail.
**Notes:** Structural nav change, not paint-only. Retain AppBar for global chrome (LanguageToggle/NotificationBell/account/Settings); rail owns primary destinations. Preserve the gamification-opt-out conditional Achievements item. Expands phase beyond a pure re-skin.

---

## FIX-01 login UX

| Option | Description | Selected |
|--------|-------------|----------|
| Inline Alert + resend | Distinct inline "verify your email" message + inline resend action; user stays on login | ✓ |
| Dedicated verify page | Standalone verify route with resend; cleaner separation, more surface | |
| Message only, no resend | Distinct message but no resend; minimal, risks leaving users stuck | |

**User's choice:** Inline Alert + resend.
**Notes:** Wrong-credentials keeps the generic error; only the unverified-email case gets the distinct message + resend. Requires an allauth resend-verification helper (none exists yet) — flagged as a research item.

---

## Light/dark scope (UIQA-01)

| Option | Description | Selected |
|--------|-------------|----------|
| Dark-only (audit one theme) | Ship the single almanac theme; audit confirms it. Matches "stretch, not required" | |
| Build light variant too | Promote the "ivory paper" light theme into scope; audit both | ✓ |

**User's choice:** Build the light "ivory paper" variant too.
**Notes:** Promotes a REQUIREMENTS-designated stretch into v1.1 scope. Extends the Phase-13 theme foundation. Roughly doubles the visual-audit surface — planner to size accordingly.

---

## UAT / milestone close (UIQA-02 / UAT-01 / OPS-01)

| Option | Description | Selected |
|--------|-------------|----------|
| One consolidated UAT; OPS-01 non-blocking | Single EN+FA browser UAT absorbs all open visual items; token rotation tracked, not a gate | ✓ |
| Consolidated UAT; OPS-01 blocks | Same UAT but OPS-01 is a hard blocker for v1.1 done | |
| Close per-screen | Re-open each phase's UAT individually | |

**User's choice:** One consolidated UAT; OPS-01 non-blocking.
**Notes:** The single browser pass absorbs Phases 13–17 visual items + the 4 open v1.0 items (P2/P10/P11/P12). OPS-01 live token rotation is a release-checklist operator action; its code seal is already verified (Phase 13).

## Claude's Discretion

- Settings + auth screens beyond FIX-01 = pure almanac re-skin (no new capability).
- Router chrome (redirects, loaders, 404) restyled; no routing-behavior change.
- Running `/gsd-ui-review` for UIQA-01 + the audit-fix loop.
- Exact rail↔AppBar responsibility split, breakpoints, and light-theme toggle placement/persistence.

## Deferred Ideas

- New product features (data export, seasonal forecasting, goal pace, gamification levels, transaction import) — v1.2+.
- Re-platforming off MUI — rejected for v1.1.
- Nyquist coverage gaps (Phase 3 / Phase 7) — optional, not gated by Phase 18.
