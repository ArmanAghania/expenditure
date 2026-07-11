# Phase 2: Locale, Calendar & RTL Foundation - Context

**Gathered:** 2026-07-12
**Status:** Ready for planning

<domain>
## Phase Boundary

Users experience the entire app natively in Persian (RTL, Jalali) or English (LTR, Gregorian) before any feature UI is built on top of it. This covers: a language switcher usable before and after login, RTL/LTR rendering, the Jalali/Gregorian calendar toggle, and the default-currency setting — all wired to the `UserSettings` model that already exists from Phase 1.

</domain>

<decisions>
## Implementation Decisions

### Locale Switching & Persistence
- **D-01:** A persistent language toggle lives in the header/top nav, visible on every page — including the signup/login pages, before any authentication exists.
- **D-02:** Before login, the initial language defaults from the browser's `Accept-Language` header/setting; the user's choice (if they override it) is remembered client-side (localStorage/cookie) across guest page views.
- **D-03:** After login, the authenticated locale syncs to the user's saved `UserSettings.locale` field (already present in the Phase 1 data model) — the header toggle both reads and writes this field once authenticated.

### Persian Numeral Display
- **D-04:** In Persian locale, numbers (amounts, dates, quantities) display using Persian digits (۰۱۲۳...), not Latin digits — matches how Iranian users expect to read numbers in a Persian-language interface. This applies to display only; underlying data storage and calculation always use standard numeric types, never Persian-digit strings.

### Default Currency Scope
- **D-05:** The default-currency setting (LOCALE-04) uses a short, curated picker: IRR, USD, EUR, and a gold-equivalent option — not a full ISO 4217 list. This matches the currencies/assets the user actually described tracking. The picker should be built so additional currencies can be added later without a structural change (e.g. a simple choices list/config, not a hardcoded 3-way conditional).

### Jalali/Gregorian Calendar Toggle Scope
- **D-06:** The calendar system is a strict per-account setting (`UserSettings.calendar_pref`, already present from Phase 1) — whatever is saved is what the user always sees across the app. Changing it happens via the settings page (or the same header control that manages locale/currency) and applies consistently everywhere, not as a per-session/per-view override.

### Claude's Discretion
- Exact visual placement/styling of the header locale/calendar/currency controls (e.g. combined settings menu vs. separate icons).
- Whether the pre-login language default is stored in localStorage vs. a cookie (browser-side implementation detail).
- Specific gold-equivalent currency code/label used in the curated currency list (e.g. "XAU" vs. a custom "GOLD" identifier) — pick whatever fits the existing `UserSettings.default_currency` CharField cleanly, this is refined further when Phase 6/8's asset tracking actually consumes it.
- Exact component/library wiring for RTL CSS (e.g. MUI's `stylis-plugin-rtl` pattern) and date pickers (`react-multi-date-picker`), per `research/STACK.md`'s existing recommendations — no new decision needed here, just correct implementation.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Project Context & Scope
- `.planning/PROJECT.md` — core value, requirement set, key decisions (bilingual/RTL/Jalali is a locked constraint, not optional)
- `.planning/REQUIREMENTS.md` — this phase covers LOCALE-01 through LOCALE-04
- `.planning/ROADMAP.md` — Phase 2 goal, success criteria, position (depends on Phase 1)

### Research (already decided the technical architecture)
- `.planning/research/STACK.md` — `jdatetime` (backend Gregorian↔Jalali conversion), `react-multi-date-picker` (frontend date input, handles Jalali+Gregorian+ranges for free — chosen over MUI X's paid Pro range picker), `django-modeltranslation` (backend translatable fields), `react-i18next` (frontend i18n), MUI's documented `stylis-plugin-rtl` pattern for RTL CSS
- `.planning/research/PITFALLS.md` — Jalali/Gregorian dual-calendar pitfalls: store Gregorian only in the DB, convert to Jalali only at the display/serializer boundary; never use a Jalali object as a Django model `default=`; leap-year (Esfand 29/30) and Nowruz-boundary round-trip test coverage required before other date-dependent features build on top
- `.planning/research/ARCHITECTURE.md` — `core`/`common` date-conversion utilities are meant to be established here and reused by every later phase

### Existing Code (Phase 1 foundation this phase builds on)
- `backend/apps/users/models.py` — `UserSettings` model already has `default_currency` (CharField, default `"IRR"`), `locale` (CharField, default `"fa"`), `calendar_pref` (CharField, default `"jalali"`) fields from Phase 1. This phase is largely about exposing/wiring these via API + frontend UI, not inventing new backend fields — extend the existing model/migration only if a genuine gap is found (e.g. constrained choices instead of free CharField).
- `frontend/src/App.tsx`, `frontend/src/main.tsx` — current placeholder scaffold from Phase 1; `frontend/package.json` has only `react`/`react-dom`/`vite`/`typescript` — MUI, TanStack Query, react-i18next, react-multi-date-picker all need to be added in this phase per `research/STACK.md`.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `UserSettings` model (backend/apps/users/models.py) — already has the three fields this phase's settings need (`locale`, `calendar_pref`, `default_currency`); needs an API endpoint (likely a small viewset/serializer in `apps/users/`) to read/update it.
- Phase 1's DRF setup (`api/urls.py`, DRF settings in `config/settings/base.py`) — this phase's settings endpoint follows the same patterns already established.

### Established Patterns
- Owner-scoped API pattern from Phase 1 (`OwnedModelViewSet`) — `UserSettings` is a 1:1 with `User`, not an `OwnedModel` subclass (per Phase 1's admin notes, it uses `user` OneToOne rather than `owner` FK), so its API view will need its own simple "get/update my own settings" endpoint rather than inheriting `OwnedModelViewSet` directly.
- Frontend is currently a bare placeholder — this phase is effectively where real frontend architecture (routing, i18n provider, MUI theme, RTL setup) gets established for every later phase to build on.

### Integration Points
- Header locale/calendar/currency controls need to read/write `UserSettings` via the API once authenticated, and use local browser storage before authentication.
- The Jalali/Gregorian conversion utility (`jdatetime` backend-side) will be reused by every future date-bearing feature (transactions, cheques, recurring bills, goals) — get this right now, per PITFALLS.md's explicit warning against retrofitting.

</code_context>

<specifics>
## Specific Ideas

- Header-based, always-visible language toggle (not tucked into a settings-only page) — explicitly requested to be usable pre-login on the signup/login screens themselves.
- Persian digit display (۰۱۲۳) is a deliberate product choice matching real Iranian app conventions, not a default assumption.
- Curated currency list (IRR/USD/EUR/gold) rather than a full ISO 4217 dropdown — directly reflects the user's actual described asset types (Rial accounts, foreign currency, gold).

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within Phase 2 scope.

</deferred>

---

*Phase: 02-locale-calendar-rtl-foundation*
*Context gathered: 2026-07-12*
