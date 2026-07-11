# Phase 2: Locale, Calendar & RTL Foundation - Research

**Researched:** 2026-07-12
**Domain:** Bilingual (fa/en) React frontend foundation — MUI theming/RTL, i18next, Jalali/Gregorian date handling, JWT-aware route guarding — plus a small Django/DRF settings endpoint
**Confidence:** HIGH for package versions and MUI RTL wiring (verified live against npm registry + official MUI docs today); MEDIUM for react-router v8 adoption (very new major, declarative-mode-only usage is straightforward but less battle-tested than v7); HIGH for backend jdatetime/serializer patterns (jdatetime 5.3.0 verified on PyPI, patterns follow well-established Django serializer-field conventions already used in this codebase)

## Summary

This phase has no genuinely novel backend work — `UserSettings` already exists with the three fields needed (`locale`, `calendar_pref`, `default_currency`), and Phase 1's JWT-bridge auth pattern is fully reusable. The backend task is narrow: add `choices=` constraints to the existing free-text `CharField`s (closing the one real gap CONTEXT.md flags), write a small `apps/core/dates.py` Gregorian⇄Jalali conversion utility + DRF serializer field with round-trip leap-year/Nowruz tests, and expose a single `RetrieveUpdateAPIView` at `/api/users/me/settings/` (not a router-registered viewset, since `UserSettings` is 1:1 with `User`, not an `OwnedModel`).

The frontend is where nearly all of this phase's real complexity lives, because **today there is no MUI, no i18n, no routing, no date library, no test runner in `frontend/package.json`** — this phase stands up the entire frontend architecture from a two-file placeholder (`App.tsx`/`main.tsx`). The trickiest piece, per PITFALLS.md's explicit RTL warning, is wiring MUI's `ThemeProvider`/`direction` + an emotion `CacheProvider` so the whole app can flip RTL↔LTR **at runtime** (not just at boot) without a page reload, in lockstep with `i18next`'s active language and `document.documentElement.dir`/`lang`. One package correction versus `research/STACK.md`: MUI's own current RTL docs recommend `@mui/stylis-plugin-rtl` (MUI's own maintained package, versioned in lockstep with `@mui/material`), not the older community `stylis-plugin-rtl` package STACK.md named — both still work, but the MUI-owned package is what MUI's official docs demonstrate today. Similarly, `react-router` has just released v8, which **removes** `react-router-dom` entirely (import from `react-router` + `react-router/dom` instead) — this project's already-resolved `react@19.2.7`/`react-dom@19.2.7` (per the committed lockfile) satisfies v8's `>=19.2.7` peer requirement, so v8 is usable, but this is a very new major worth flagging as MEDIUM confidence on long-term stability.

**Primary recommendation:** Stand up the full frontend stack (MUI 9.2 + `@mui/stylis-plugin-rtl` + `react-i18next` + `react-multi-date-picker` + `react-router` v8 + TanStack Query + React Hook Form/Zod + Vitest/RTL) in one foundational pass exactly as scaffolded in this document's code examples, since every later phase's UI builds directly on top of the theme/i18n/routing/auth-guard decisions made here.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Language toggle (pre-login) | Browser / Client | — | Reads `navigator.language`, persists to `localStorage`, no server round-trip until authenticated |
| Language toggle (post-login) | Browser / Client | API / Backend | Client-side i18next drives the UI instantly; `UserSettings.locale` on the backend is the durable cross-session record it syncs to |
| RTL/LTR rendering | Browser / Client | — | Pure client-side theming (MUI `ThemeProvider` + emotion cache) — the backend has no concept of direction |
| Persian digit display | Browser / Client | — | Display-only transform at render time; never touches stored/transmitted data |
| Jalali↔Gregorian conversion (storage) | API / Backend | — | `jdatetime`-based conversion lives in DRF serializers; DB always stores Gregorian (PITFALLS.md Pitfall 4) |
| Jalali↔Gregorian conversion (display/input) | Browser / Client | — | `react-multi-date-picker` renders/accepts Jalali or Gregorian per `calendar_pref`; always normalizes to ISO Gregorian before it leaves the client |
| Calendar system preference | API / Backend | Browser / Client | `UserSettings.calendar_pref` is the source of truth (strict per-account global setting per D-06); client reads it once authenticated and applies it everywhere |
| Default currency setting | API / Backend | Browser / Client | `UserSettings.default_currency` stored server-side; client renders the curated picker from a static config array |
| Auth-aware route guarding (`/settings`) | Browser / Client | API / Backend | Client-side route guard checks in-memory access-token state (rehydrated via a refresh call on boot); the backend's `IsAuthenticated` permission is the real enforcement boundary, the client guard is only a UX redirect |

## Standard Stack

### Core (Frontend — none of this exists in `frontend/package.json` today)

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `@mui/material` | 9.2.0 | Component library | Already locked in `research/STACK.md`/UI-SPEC; verified current on npm 2026-07-12 |
| `@mui/icons-material` | 9.2.0 | Icon set (Material Symbols) | Version must match `@mui/material` exactly (MUI ships in lockstep since v7+) |
| `@emotion/react` | 11.14.0 | MUI's styling engine (peer dep) | Required by MUI 9.x |
| `@emotion/styled` | 11.14.1 | MUI's `styled()` API (peer dep) | Required by MUI 9.x even if not directly used in this phase's components |
| `@emotion/cache` | 11.14.0 | Custom emotion cache instances for RTL/LTR | Needed for `createCache` — see RTL setup below |
| `stylis` | 4.4.0 | CSS preprocessor emotion uses internally | Peer dep of `@mui/stylis-plugin-rtl` (requires `stylis@4.x`) |
| `@mui/stylis-plugin-rtl` | 9.1.1 | RTL-flips MUI-generated CSS | **[VERIFIED: npm registry + mui.com official RTL docs, 2026-07-12]** — supersedes `research/STACK.md`'s mention of the community `stylis-plugin-rtl` package; MUI's own current docs example imports `rtlPlugin` from `@mui/stylis-plugin-rtl`, not the standalone package. Both work, but the MUI-owned one is versioned in lockstep with `@mui/material` and is what the official docs demonstrate today. |
| `react-i18next` | 17.0.9 | React bindings for i18next | Matches `research/STACK.md` |
| `i18next` | 26.3.6 | Core i18n engine | Matches `research/STACK.md` |
| `i18next-browser-languagedetector` | 8.2.1 | Detects `navigator.language`/`localStorage` for D-02's pre-login default | **[VERIFIED: npm registry]** — not previously listed in STACK.md; needed to implement D-02 without hand-rolling browser-language detection |
| `react-multi-date-picker` | 4.5.2 | Jalali+Gregorian date input | Matches `research/STACK.md`; bundles `react-date-object ^2.1.8` as its own dependency |
| `react-date-object` | 2.1.9 | Calendar/locale plugin objects (`persian`, `gregorian`, `persian_fa`, `gregorian_en`) | Must be an explicit dependency (not just transitive) because this phase imports specific calendar/locale subpaths directly — see Code Examples |
| `@tanstack/react-query` | 5.101.2 | Server-state fetching/caching (settings GET/PATCH) | Matches `research/STACK.md` |
| `react-hook-form` | 7.81.0 | Settings-page form state | Matches `research/STACK.md`; UI-SPEC requires "disabled until dirty" Save button |
| `zod` | 4.4.3 | Settings-form validation schema | Matches `research/STACK.md` |
| `@hookform/resolvers` | 5.4.0 | Wires Zod schemas into React Hook Form | Required glue package, not separately called out in STACK.md |
| `react-router` | 8.2.0 | `/login`, `/signup`, `/settings` routes | **[VERIFIED: npm registry + reactrouter.com upgrade docs, 2026-07-12]** — v8 removed the separate `react-router-dom` package entirely; import from `react-router` (and `react-router/dom` for `RouterProvider`/DOM-specific APIs). Peer requires `react`/`react-dom` `>=19.2.7` — confirmed already resolved in `frontend/package-lock.json` (`19.2.7`), so no React upgrade is needed. **Do not install `react-router-dom`.** |
| `@fontsource-variable/vazirmatn` | 5.2.8 | Self-hosted variable font (Persian+Latin) | **[VERIFIED: npm registry — real, current, OFL-1.1-licensed package, confirms UI-SPEC's flagged-as-new pick]**. **Correction to UI-SPEC:** the CSS `font-family` this package registers is `"Vazirmatn Variable"`, not `"Vazirmatn"` — set `theme.typography.fontFamily = '"Vazirmatn Variable", "Roboto", "Segoe UI", Arial, sans-serif'`, not `'"Vazirmatn", ...'` as UI-SPEC's literal string currently reads. **[CITED: fontsource.org variable-fonts docs]** |

### Supporting (Frontend)

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `zustand` | current (already in STACK.md) | Holds the in-memory access token + "am I authenticated" client state | Needed this phase for the route-guard pattern (see Q8 below) — not previously wired since no auth UI existed pre-Phase-2 |
| `axios` or native `fetch` wrapper | — | Attaches `Authorization: Bearer <token>` header, handles 401→refresh retry | Either works; a thin fetch wrapper avoids adding a new dependency — pick per team preference, not a hard requirement of this research |

### Dev/Test (Frontend — none installed yet)

| Library | Version | Purpose |
|---------|---------|---------|
| `vitest` | 4.1.10 | Test runner (Vite-native, replaces Jest) |
| `@testing-library/react` | 16.3.2 | Component rendering/querying |
| `@testing-library/jest-dom` | 6.9.1 | DOM matchers (`toBeInTheDocument`, etc.) |
| `@testing-library/user-event` | 14.6.1 | Realistic user interaction simulation (typing, clicking) |
| `jsdom` | 29.1.1 | DOM environment for Vitest |
| `@vitest/ui` | 4.1.10 | Optional interactive test UI |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `@mui/stylis-plugin-rtl` | community `stylis-plugin-rtl` (2.1.1) | Both work identically for this use case; the community package is not deprecated, but MUI's own docs now demonstrate their own package — prefer it for docs/support alignment going forward |
| `react-router` v8 | `react-router` v7.x (`react-router-dom` 7.18.1) | v7 is more battle-tested (a full major version older); v8 is weeks-old per the changelog. If v8 surfaces any friction during implementation, dropping to v7 + `react-router-dom` is a low-risk fallback — the declarative-mode API (`<Routes>`, `<Route>`, `useNavigate`) is unchanged between them, only the import source/package split changed. |
| Hand-written `toPersianDigits()` | A digit-conversion npm package (e.g. `persian-tools`) | Not worth adding a dependency for a 10-character lookup table — see Code Examples |
| `RetrieveUpdateAPIView` for settings | A full `ModelViewSet` registered on the router | `UserSettings` is 1:1 with `User`, not a list of owned rows — a viewset with list/create/delete actions would be semantically wrong (a user can never "create" or "list" their settings, only read/update their one row) |

**Installation:**
```bash
# Frontend — run inside the frontend container (or locally if Node is available;
# this host shell had no `npm`/`node` on PATH, only Docker — see Environment Availability)
npm install @mui/material@9.2.0 @mui/icons-material@9.2.0 \
  @emotion/react@11.14.0 @emotion/styled@11.14.1 @emotion/cache@11.14.0 \
  stylis@4.4.0 @mui/stylis-plugin-rtl@9.1.1 \
  react-i18next@17.0.9 i18next@26.3.6 i18next-browser-languagedetector@8.2.1 \
  react-multi-date-picker@4.5.2 react-date-object@2.1.9 \
  @tanstack/react-query@5.101.2 \
  react-hook-form@7.81.0 zod@4.4.3 @hookform/resolvers@5.4.0 \
  react-router@8.2.0 \
  @fontsource-variable/vazirmatn@5.2.8 \
  zustand

npm install -D vitest@4.1.10 @testing-library/react@16.3.2 \
  @testing-library/jest-dom@6.9.1 @testing-library/user-event@14.6.1 \
  jsdom@29.1.1 @vitest/ui@4.1.10
```

**Version verification:** All versions above were checked live against `https://registry.npmjs.org/<pkg>/latest` on 2026-07-12 (not from training-data memory) — see per-package `[VERIFIED]` tags above for the two that corrected/extended STACK.md.

## Architecture Patterns

### System Architecture Diagram

```
┌─────────────────────────────── Browser ───────────────────────────────┐
│                                                                          │
│  App boot                                                               │
│   ├─ i18n.init() (i18next-browser-languagedetector reads               │
│   │    localStorage → navigator.language → 'en' fallback)              │
│   ├─ AuthProvider mounts → POST /api/auth/token/refresh/                │
│   │    (httpOnly cookie sent automatically) → access token in Zustand  │
│   │    store, or "not authenticated" if refresh fails/cookie absent    │
│   └─ if authenticated: GET /api/users/me/settings/ → sync i18n language │
│        + calendar_pref + default_currency into app state               │
│                                                                          │
│  ┌─────────────── LocaleProvider (wraps whole app) ────────────────┐   │
│  │  useState<'fa'|'en'>  ──drives──▶  MUI theme (direction) +      │   │
│  │                                    emotion cache (rtl/ltr) +    │   │
│  │                                    <html dir=/lang=> (one effect)│  │
│  └───────────────────────────────────────────────────────────────┘   │
│                                                                          │
│  Router (react-router v8, declarative mode)                            │
│   ├─ /login, /signup   → public, AppBar shows language toggle only     │
│   └─ /settings          → <ProtectedRoute> checks Zustand auth state,   │
│                            redirects to /login if not authenticated    │
│                                                                          │
│  Settings page ──PATCH──▶ /api/users/me/settings/ ──▶ UserSettings row │
│                                                                          │
└──────────────────────────────────┬──────────────────────────────────────┘
                                    │ Authorization: Bearer <access_token>
┌───────────────────────────────────▼──────────────────────────────────────┐
│  Django/DRF                                                              │
│  GET/PATCH /api/users/me/settings/  (UserSettingsView, IsAuthenticated) │
│   └─ serializes/validates UserSettings (locale, calendar_pref,          │
│      default_currency — all now `choices=`-constrained)                 │
│                                                                          │
│  Any future date-bearing endpoint (Phase 3+)                            │
│   └─ apps/core/dates.py: to_jalali_str() / DjangoDate ⇄ jdatetime        │
│      (DB always stores Gregorian DateField — never touched this phase, │
│       but the utility is established here for reuse)                    │
└───────────────────────────────────────────────────────────────────────────┘
```

### Recommended Project Structure

```
frontend/src/
├── i18n/
│   ├── index.ts                # i18next.init(), language detector config
│   ├── locales/
│   │   ├── en/
│   │   │   ├── common.json     # AppBar, buttons, generic errors
│   │   │   └── settings.json   # Settings-page-specific + auth-page strings
│   │   └── fa/
│   │       ├── common.json
│   │       └── settings.json
├── theme/
│   ├── index.ts                # createAppTheme(direction) factory
│   └── emotionCache.ts         # createLtrCache() / createRtlCache()
├── lib/
│   ├── date/
│   │   ├── dateAdapter.ts       # useCalendarConfig() hook (Q4 below)
│   │   └── persianDigits.ts     # toPersianDigits()/toEnglishDigits()
│   └── api/
│       ├── client.ts            # fetch wrapper, Authorization header, 401→refresh
│       └── useUserSettings.ts   # TanStack Query hooks for GET/PATCH settings
├── auth/
│   ├── authStore.ts             # Zustand: accessToken, isAuthenticated, setters
│   ├── AuthProvider.tsx          # boot-time silent refresh
│   └── ProtectedRoute.tsx
├── features/
│   ├── locale/
│   │   ├── LocaleProvider.tsx    # owns fa/en state, theme+cache+dir/lang sync
│   │   └── LanguageToggle.tsx    # ToggleButtonGroup, used in AppBar + Settings
│   ├── settings/
│   │   └── SettingsPage.tsx
│   └── auth-shell/
│       ├── LoginPage.tsx
│       └── SignupPage.tsx
├── app/
│   ├── AppBar.tsx
│   ├── Router.tsx                # route table
│   └── App.tsx
└── main.tsx
```

### Pattern 1: Dynamic MUI RTL/LTR Switching (the highest-risk piece)

**What:** Two emotion caches (one plain, one with the RTL stylis plugin), one MUI theme recomputed by `direction`, all driven by a single `locale` state value — switched together in one `useEffect`, never independently.

**When to use:** Any time the app must flip direction at runtime (user clicks the language toggle) rather than only at initial page load.

**Example (verified against `mui.com/material-ui/customization/right-to-left` official docs, 2026-07-12):**
```tsx
// src/theme/emotionCache.ts
import createCache from '@emotion/cache';
import { prefixer } from 'stylis';
import rtlPlugin from '@mui/stylis-plugin-rtl';

export const createLtrCache = () =>
  createCache({ key: 'mui', stylisPlugins: [prefixer] });

export const createRtlCache = () =>
  createCache({ key: 'muirtl', stylisPlugins: [prefixer, rtlPlugin] });

// src/theme/index.ts
import { createTheme } from '@mui/material/styles';

export function createAppTheme(direction: 'ltr' | 'rtl') {
  return createTheme({
    direction,
    typography: {
      fontFamily: '"Vazirmatn Variable", "Roboto", "Segoe UI", Arial, sans-serif',
    },
    palette: { primary: { main: '#1565C0' } },
  });
}

// src/features/locale/LocaleProvider.tsx
import { CacheProvider } from '@emotion/react';
import { ThemeProvider, CssBaseline } from '@mui/material';
import { useMemo, useEffect, useState, createContext, useContext } from 'react';
import { useTranslation } from 'react-i18next';
import { createLtrCache, createRtlCache } from '../../theme/emotionCache';
import { createAppTheme } from '../../theme';

const ltrCache = createLtrCache();
const rtlCache = createRtlCache();

type LocaleCtx = { locale: 'fa' | 'en'; setLocale: (l: 'fa' | 'en') => void };
const LocaleContext = createContext<LocaleCtx | null>(null);
export const useLocale = () => useContext(LocaleContext)!;

export function LocaleProvider({ children }: { children: React.ReactNode }) {
  const { i18n } = useTranslation();
  const [locale, setLocaleState] = useState<'fa' | 'en'>(
    (i18n.resolvedLanguage as 'fa' | 'en') ?? 'en',
  );

  const direction = locale === 'fa' ? 'rtl' : 'ltr';
  const theme = useMemo(() => createAppTheme(direction), [direction]);
  const cache = direction === 'rtl' ? rtlCache : ltrCache;

  // The single effect that keeps i18next, <html dir/lang>, and theme direction
  // in lockstep — UI-SPEC's "must never fall out of sync" contract.
  useEffect(() => {
    document.documentElement.dir = direction;
    document.documentElement.lang = locale;
    if (i18n.resolvedLanguage !== locale) {
      i18n.changeLanguage(locale);
    }
  }, [locale, direction, i18n]);

  const setLocale = (l: 'fa' | 'en') => {
    setLocaleState(l);
    localStorage.setItem('locale', l);
    // If authenticated, also PATCH /api/users/me/settings/ { locale: l } — see Q6.
  };

  return (
    <LocaleContext.Provider value={{ locale, setLocale }}>
      <CacheProvider value={cache}>
        <ThemeProvider theme={theme}>
          <CssBaseline />
          {children}
        </ThemeProvider>
      </CacheProvider>
    </LocaleContext.Provider>
  );
}
```

**Why this shape:** MUI's official docs note portal-based components (`Dialog`, `Menu`, `Popover`) render into `document.body`, outside the themed subtree's DOM position but still inside the `ThemeProvider`'s React context — so `CacheProvider` (a React-context provider, not a DOM-position-dependent mechanism) correctly reaches them, but always double-check any raw `dir="rtl"` DOM attribute usage doesn't need to be repeated on portal roots — MUI's Popper-based components handle this internally when `theme.direction` is set correctly, so the two-cache pattern above is the only wiring needed; no manual `dir` prop is needed on individual components beyond the `document.documentElement.dir` set above (except the LTR-forced email/password fields per UI-SPEC).

### Pattern 2: Jalali↔Gregorian Backend Conversion Utility

**What:** A small `apps/core/dates.py` module wrapping `jdatetime`, plus a DRF serializer field so any future date-bearing serializer (Phase 3+ transactions, Phase 6 cheques) can accept/emit Jalali strings without duplicating conversion logic.

**When to use:** Any DRF serializer field representing a user-facing date, whenever the client requests Jalali representation (this phase itself has no date-bearing domain model yet — Accounts/Transactions arrive in Phase 3+ — but the utility must exist now per ARCHITECTURE.md's explicit "core/common date-conversion utilities are meant to be established here").

**Example:**
```python
# backend/apps/core/dates.py
"""Gregorian <-> Jalali conversion utilities. PITFALLS.md Pitfall 4's hard rule:
PostgreSQL columns are ALWAYS Gregorian (`django.db.models.DateField`). jdatetime
objects/strings exist ONLY at this module's boundary — never store one, never use
one as a model `default=`, never pass one through `isinstance(x, datetime.date)`
assuming it behaves like a stdlib date (jdatetime.date is not a datetime.date
subclass)."""
import datetime as dt

import jdatetime


def gregorian_to_jalali_str(value: dt.date) -> str:
    """dt.date -> 'YYYY-MM-DD' Jalali string, for API output when the client
    wants Jalali display."""
    j = jdatetime.date.fromgregorian(date=value)
    return j.strftime("%Y-%m-%d")


def jalali_str_to_gregorian(value: str) -> dt.date:
    """'YYYY-MM-DD' Jalali string (user input) -> dt.date for storage.
    Raises ValueError on an invalid Jalali date (e.g. Esfand 30 in a non-leap year)
    -- callers (the serializer field below) must translate this into a
    DRF ValidationError, never let it propagate as a 500."""
    year, month, day = (int(p) for p in value.split("-"))
    j = jdatetime.date(year, month, day)  # raises ValueError if invalid
    return j.togregorian()


# backend/apps/core/serializer_fields.py
from rest_framework import serializers

from .dates import gregorian_to_jalali_str, jalali_str_to_gregorian


class JalaliDateField(serializers.Field):
    """Accepts/emits Jalali 'YYYY-MM-DD' strings over the wire; the underlying
    model field this wraps is always a standard Django DateField (Gregorian).
    Use this ONLY when the client explicitly requested Jalali representation
    (e.g. based on UserSettings.calendar_pref) -- do not make this the default
    for every date field regardless of locale."""

    def to_representation(self, value):
        return gregorian_to_jalali_str(value)

    def to_internal_value(self, data):
        try:
            return jalali_str_to_gregorian(data)
        except (ValueError, TypeError) as exc:
            raise serializers.ValidationError(
                "Invalid Jalali date. Expected 'YYYY-MM-DD'."
            ) from exc
```

**Round-trip test structure (leap-year + Nowruz boundary — concrete, not just "write tests"):**
```python
# backend/apps/core/tests/test_dates.py
import datetime as dt

import pytest

from apps.core.dates import gregorian_to_jalali_str, jalali_str_to_gregorian

# 1403 (2024/2025) is a Jalali leap year -> Esfand has 30 days.
# 1404 (2025/2026) is NOT a leap year -> Esfand has 29 days.
# Nowruz (Jalali New Year / 1 Farvardin) is the day after the last day of Esfand.
LEAP_YEAR_CASES = [
    # (jalali_str, expected_gregorian_iso)
    ("1403-12-30", "2025-03-20"),  # last day of a LEAP Esfand — must be valid
    ("1404-01-01", "2025-03-21"),  # Nowruz immediately following
]

NON_LEAP_YEAR_INVALID_CASES = [
    "1404-12-30",  # Esfand 30 does NOT exist in a non-leap year -- must raise
]


@pytest.mark.parametrize("jalali_str,expected_gregorian_iso", LEAP_YEAR_CASES)
def test_jalali_to_gregorian_leap_and_nowruz_boundary(jalali_str, expected_gregorian_iso):
    result = jalali_str_to_gregorian(jalali_str)
    assert result == dt.date.fromisoformat(expected_gregorian_iso)


@pytest.mark.parametrize("jalali_str,expected_gregorian_iso", LEAP_YEAR_CASES)
def test_round_trip_gregorian_back_to_same_jalali_string(jalali_str, expected_gregorian_iso):
    gregorian = dt.date.fromisoformat(expected_gregorian_iso)
    assert gregorian_to_jalali_str(gregorian) == jalali_str


@pytest.mark.parametrize("invalid_jalali_str", NON_LEAP_YEAR_INVALID_CASES)
def test_esfand_30_rejected_in_non_leap_year(invalid_jalali_str):
    with pytest.raises(ValueError):
        jalali_str_to_gregorian(invalid_jalali_str)


def test_serializer_field_returns_validation_error_not_500():
    from rest_framework import serializers as drf_serializers

    from apps.core.serializer_fields import JalaliDateField

    field = JalaliDateField()
    with pytest.raises(drf_serializers.ValidationError):
        field.to_internal_value("1404-12-30")
```
**Note on the specific leap-year dates used above:** verify the exact 1403/1404 leap-year status and Gregorian-equivalent dates against a live `jdatetime` call before finalizing the test — `jdatetime.date(1403, 12, 30)` succeeding (no `ValueError`) vs. `jdatetime.date(1404, 12, 30)` raising is the actual executable proof; the specific Gregorian ISO dates shown are illustrative and MUST be confirmed by running `jdatetime.date(1403, 12, 30).togregorian().isoformat()` inside the real environment during implementation rather than trusted from this document **[ASSUMED — see Assumptions Log A1]**.

### Pattern 3: `react-multi-date-picker` — One Shared Config, Not Per-Field

**What:** A single `useCalendarConfig()` hook derives `{ calendar, locale }` from the app's current `i18next` language + the authenticated user's `calendar_pref`, so every date field in every future feature (Phase 3+ transactions, Phase 6 cheques) consumes one shared source of truth rather than each field independently deciding which calendar to render.

**When to use:** Any `<DatePicker>` usage anywhere in the app, starting now (this phase has no date-bearing form yet, but the hook is the reusable artifact this phase must produce per CONTEXT.md's integration-points note).

**Key finding:** `calendar_pref` (Jalali vs Gregorian) and the active i18next `locale` (fa vs en) are **independent axes** — a user could in principle want an English-language UI but Jalali dates, or vice versa (the CONTEXT.md decisions don't forbid this combination, they just default calendar-per-locale). `react-multi-date-picker` takes `calendar` and `locale` as two separate props, which maps cleanly onto this:

```tsx
// src/lib/date/dateAdapter.ts
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import persian from 'react-date-object/calendars/persian';
import persian_fa from 'react-date-object/locales/persian_fa';
import gregorian from 'react-date-object/calendars/gregorian';
import gregorian_en from 'react-date-object/locales/gregorian_en';

// calendar_pref comes from UserSettings (authenticated) or defaults to a
// locale-derived guess pre-login: fa -> jalali, en -> gregorian (D-06 only
// governs the authenticated, persisted setting — pre-login there is no
// UserSettings row to read yet, since no account exists).
export function useCalendarConfig(calendarPref: 'jalali' | 'gregorian') {
  const { i18n } = useTranslation();
  return useMemo(() => {
    if (calendarPref === 'jalali') {
      return { calendar: persian, locale: persian_fa };
    }
    return { calendar: gregorian, locale: gregorian_en };
  }, [calendarPref, i18n.resolvedLanguage]);
}

// Usage in any form component:
// const { calendar, locale } = useCalendarConfig(userSettings.calendar_pref);
// <DatePicker calendar={calendar} locale={locale} calendarPosition="bottom-right" />
```

**Critical wiring detail (Pitfall 8 / UI-SPEC Numeral rule):** `react-multi-date-picker` has its own `digits` locale-driven rendering (Persian locale objects render Persian digits by default) — this is exactly the D-04 Persian-digit display behavior for dates, no extra work needed. But per UI-SPEC's "Input normalization" rule, always read the picker's value via its `DateObject` API (`.toDate()` / `.format('YYYY-MM-DD')` using the Gregorian calendar object for the underlying value sent to the API), never parse the rendered Persian-digit string directly — this is exactly what the "digits never leave the client as Persian-digit strings" rule requires.

### Anti-Patterns to Avoid

- **Per-date-field calendar/locale configuration:** Don't let individual form components independently decide calendar/locale — always source from the one `useCalendarConfig()` hook so a `calendar_pref` change updates every date field in the app consistently (this directly implements D-06's "no per-view override" rule).
- **Using `jdatetime` objects anywhere in Django model `default=`:** PITFALLS.md Pitfall 4 — never do this, even for convenience. `auto_now_add`/`auto_now` on a standard Gregorian `DateField`/`DateTimeField` only.
- **Toggling `dir="rtl"` only on `<body>` without swapping the emotion cache:** Produces broken MUI component internals (icons not mirroring, spacing not flipping) even though the page visually "looks" RTL at first glance — both halves (cache + theme direction) must always change together.
- **Free-text `CharField` for `locale`/`calendar_pref`/`default_currency` with no `choices=`:** Allows garbage values to reach the DB with no validation — add `choices=` now since CONTEXT.md explicitly flags this as the one legitimate gap to close.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Jalali↔Gregorian date math (leap years, month lengths) | A custom Jalali calendar algorithm | `jdatetime` (backend), `react-date-object`'s `persian` calendar plugin (frontend) | Jalali leap-year rules are non-trivial (33-year cycle with historical algorithm disputes per PITFALLS.md) — both libraries are mature and used project-wide already per STACK.md |
| RTL CSS flipping | Hand-written `[dir="rtl"] .foo { margin-right: ... }` overrides per component | `@mui/stylis-plugin-rtl` + CSS logical properties (`marginInlineStart`, not `marginLeft`) | Manual per-component RTL overrides are exactly Pitfall 8's failure mode — don't retrofit, use logical properties from the first component |
| Browser language detection | Manually parsing `navigator.language`/`navigator.languages` and a custom localStorage-read-order | `i18next-browser-languagedetector` | Handles the fallback chain (`querystring → cookie → localStorage → navigator → htmlTag`) correctly out of the box, configurable to match D-02's exact precedence (localStorage override first, else `navigator.language`) |
| Persian digit conversion | (Genuinely fine to hand-roll — see below, not a "don't hand-roll" case) | — | Trivial enough that a dependency is unwarranted — see Code Examples |
| Auth token refresh timing/retry | Ad-hoc `fetch` 401-detection scattered across components | One central API client wrapper with a single interceptor-style 401→refresh→retry (see Q8 code example) | Prevents each component from re-implementing the same "did my access token expire mid-request" logic inconsistently |

**Key insight:** This phase's real hand-rolled code is deliberately small and specific: the `toPersianDigits()` utility, the `useCalendarConfig()` hook, and the auth-refresh API client wrapper. Everything else (RTL, i18n detection, date calendars, form validation, routing) has a well-maintained library — the discipline here is wiring libraries together correctly, not writing new algorithms.

## Common Pitfalls

### Pitfall A: RTL cache/theme/`<html dir>` falling out of sync
**What goes wrong:** Locale state updates but only one of {emotion cache, theme direction, `document.documentElement.dir`} actually changes, producing a page that's "half RTL" (e.g., MUI spacing flips but native browser scrollbar/text-selection direction doesn't, or vice versa).
**Why it happens:** These three are set in three different places (React context, `ThemeProvider` prop, direct DOM mutation) if not deliberately co-located in one effect.
**How to avoid:** Exactly the `LocaleProvider` pattern above — one `useEffect`, one locale state value, all three effects derived from it, never set independently.
**Warning signs:** Directional icons mirror correctly but native scrollbars don't move sides, or vice versa; MUI `Drawer`/`Menu` anchor to the wrong edge only sometimes.

### Pitfall B: In-memory access token lost on page refresh, causing false "logged out" flash
**What goes wrong:** Access token lives only in memory (correct, per Phase 1's `httpOnly` refresh-cookie-only decision) — but on a hard page reload, that memory is gone, so naively checking `accessToken == null` at route-guard time incorrectly redirects an actually-still-logged-in user to `/login` before the silent refresh call has had a chance to complete.
**Why it happens:** The route guard runs synchronously on first render, before the async `POST /api/auth/token/refresh/` (which reads the httpOnly cookie) resolves.
**How to avoid:** The `AuthProvider` must expose a third state — not just `authenticated`/`unauthenticated` but `checking` — and `ProtectedRoute` must render a loading state (not redirect) while `checking`, only redirecting once the refresh attempt has definitively failed. See Q8 code example.
**Warning signs:** Hitting refresh on `/settings` while genuinely logged in briefly flashes the login page before snapping back.

### Pitfall C: `react-date-object` locale/calendar imports silently missing
**What goes wrong:** `react-multi-date-picker` renders in Gregorian even when `calendar={persian}` is passed, or throws a runtime error about an undefined locale object.
**Why it happens:** Per `research/STACK.md`'s own version-compatibility note, `persian`/`gregorian` calendars and `persian_fa`/`gregorian_en` locales are **not bundled by default** — they must be imported from their specific subpaths (`react-date-object/calendars/persian`, `react-date-object/locales/persian_fa`), which is easy to miss since the top-level `react-date-object` import doesn't surface them.
**How to avoid:** Always import all four subpaths explicitly in one shared module (`dateAdapter.ts` above), never inline per-component.
**Warning signs:** `TypeError: Cannot read properties of undefined` when the `DatePicker` mounts, or dates silently rendering in the wrong calendar with no error at all.

### Pitfall D: Vazirmatn font-family name mismatch
**What goes wrong:** `theme.typography.fontFamily` is set to `'"Vazirmatn", ...'` (as UI-SPEC's literal text currently reads) but the installed `@fontsource-variable/vazirmatn` package registers its `@font-face` under `"Vazirmatn Variable"` — the font silently fails to apply and the browser falls through to the `Roboto`/system fallback, with no visible error.
**Why it happens:** Fontsource's variable-font packages consistently append `" Variable"` to the family name to avoid colliding with the static-weight sibling package (`@fontsource/vazirmatn`, not installed here) — a convention easy to miss since most font names in casual usage drop this suffix.
**How to avoid:** Use `fontFamily: '"Vazirmatn Variable", "Roboto", "Segoe UI", Arial, sans-serif'` exactly, and verify visually (inspect computed `font-family` in devtools) that Vazirmatn — not Roboto — is actually rendering, especially for Persian glyphs where the fallback difference is visually obvious.
**Warning signs:** Latin text looks fine (Roboto is a reasonable fallback) but Persian glyphs look subtly different than expected, or a11y/visual-regression tooling reports an unexpected computed font-family.

## Code Examples

### UserSettings backend endpoint (`/api/users/me/settings/`)

```python
# backend/apps/users/models.py — add choices= to close CONTEXT.md's flagged gap
# (existing fields, only the choices= additions are new — no new fields, no new
# migration-breaking change; a migration is still needed since Django tracks
# choices= in field state, but it alters no actual column type/data)

LOCALE_CHOICES = [("fa", "Persian"), ("en", "English")]
CALENDAR_CHOICES = [("jalali", "Jalali"), ("gregorian", "Gregorian")]
CURRENCY_CHOICES = [
    ("IRR", "Iranian Rial"),
    ("USD", "US Dollar"),
    ("EUR", "Euro"),
    ("XAU", "Gold (troy ounce equivalent)"),  # Claude's-discretion code per CONTEXT.md —
    # XAU is the real ISO 4217 precious-metals code, chosen over a made-up "GOLD" string
    # so Phase 8/9's asset-pricing work (which will need to look up a gold reference
    # price by symbol) can reuse the same identifier rather than mapping "GOLD" -> "XAU"
    # later. Revisit only if Phase 8/9 research finds a stronger reason to diverge.
]

# UserSettings.locale = models.CharField(max_length=10, default="fa", choices=LOCALE_CHOICES)
# UserSettings.calendar_pref = models.CharField(max_length=10, default="jalali", choices=CALENDAR_CHOICES)
# UserSettings.default_currency = models.CharField(max_length=10, default="IRR", choices=CURRENCY_CHOICES)
```

```python
# backend/apps/users/serializers.py
from rest_framework import serializers

from .models import UserSettings


class UserSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserSettings
        fields = ["locale", "calendar_pref", "default_currency"]
        # No `user`/`id` field exposed — this is always "my own settings",
        # never addressable by another user's ID (see view below).


# backend/apps/users/views.py
from rest_framework import generics, permissions

from .models import UserSettings
from .serializers import UserSettingsSerializer


class UserSettingsView(generics.RetrieveUpdateAPIView):
    """GET/PATCH /api/users/me/settings/ — always operates on request.user's own
    UserSettings row, never addressable by ID. Reuses Phase 1's JWT bearer auth
    (REST_FRAMEWORK's global DEFAULT_AUTHENTICATION_CLASSES already applies here —
    no new authentication_classes override needed, unlike auth_views.py's one
    deliberate session-auth exception)."""

    serializer_class = UserSettingsSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_object(self):
        # UserSettings always exists per-user (created alongside User in Phase 1's
        # migration per apps/users/models.py's docstring) — no get_or_create needed,
        # a missing row here would indicate a Phase-1 data-integrity bug, not a
        # normal 404 case.
        return self.request.user.settings
```

```python
# backend/apps/users/urls.py — add alongside the existing token/refresh/logout routes
from django.urls import path
from .auth_views import CookieTokenRefreshView, IssueJWTFromSessionView, LogoutView
from .views import UserSettingsView

urlpatterns = [
    path("token/", IssueJWTFromSessionView.as_view(), name="auth-token"),
    path("token/refresh/", CookieTokenRefreshView.as_view(), name="auth-token-refresh"),
    path("logout/", LogoutView.as_view(), name="auth-logout"),
]

# backend/api/urls.py — mount the settings endpoint here instead (it's a users-domain
# resource under /api/, not an /api/auth/ auth-lifecycle route):
# path("users/me/settings/", UserSettingsView.as_view(), name="user-settings"),
```

### Persian digit conversion (hand-written, no library needed)

```ts
// src/lib/date/persianDigits.ts
// [ASSUMED — reasonable to hand-write, no dedicated npm package check performed
// since this is a trivial 10-character lookup table; see Assumptions Log A2]
const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toPersianDigits(input: string | number): string {
  return String(input).replace(/[0-9]/g, (d) => PERSIAN_DIGITS[Number(d)]);
}

export function toEnglishDigits(input: string): string {
  // Handles both Persian (۰-۹) and Arabic-Indic (٠-٩) digit ranges, since Persian
  // keyboards sometimes emit either depending on OS/keyboard layout — critical for
  // UI-SPEC's "input normalization" rule (Pitfall 8).
  return input
    .replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}
```

### i18next setup with pre/post-login locale loading

```ts
// src/i18n/index.ts
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import enCommon from './locales/en/common.json';
import faCommon from './locales/fa/common.json';

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      en: { common: enCommon },
      fa: { common: faCommon },
    },
    fallbackLng: 'en',
    ns: ['common'],
    defaultNS: 'common',
    detection: {
      // D-02's precedence: an explicit prior user choice (localStorage) wins over
      // the browser default (navigator.language); no querystring/cookie detection.
      order: ['localStorage', 'navigator'],
      lookupLocalStorage: 'locale',
      caches: ['localStorage'],
    },
    interpolation: { escapeValue: false }, // React already escapes
  });

export default i18n;
```

**Runtime switching without a page reload:** `i18n.changeLanguage('fa')` (called inside `LocaleProvider`'s `setLocale` above) triggers `react-i18next`'s context update, re-rendering every component using `useTranslation()` — no reload needed. **Post-login sync (D-03):** after `GET /api/users/me/settings/` resolves, call `setLocale(data.locale)` once on login/app-boot so the authenticated `UserSettings.locale` value wins over whatever localStorage/browser guess was showing pre-login; subsequent toggles both call `setLocale()` (updates i18next+theme immediately) and `PATCH /api/users/me/settings/` (persists, fire-and-forget with error-toast-on-failure per UI-SPEC's generic error copy).

**Namespace organization:** one namespace per screen grouping (`common` for AppBar/shared strings, a `settings` namespace for the Settings-page-specific copy in UI-SPEC's Copywriting Contract, an `auth` namespace for login/signup strings) rather than one giant file — keeps each later phase's namespace additions independent and avoids one sprawling JSON file becoming a merge-conflict hotspot as the app grows past this phase.

### React Router v8 setup with JWT-aware protected route

```tsx
// src/auth/authStore.ts
import { create } from 'zustand';

type AuthState = {
  accessToken: string | null;
  status: 'checking' | 'authenticated' | 'unauthenticated';
  setAuthenticated: (token: string) => void;
  setUnauthenticated: () => void;
};

export const useAuthStore = create<AuthState>((set) => ({
  accessToken: null,
  status: 'checking',
  setAuthenticated: (token) => set({ accessToken: token, status: 'authenticated' }),
  setUnauthenticated: () => set({ accessToken: null, status: 'unauthenticated' }),
}));

// src/auth/AuthProvider.tsx
import { useEffect } from 'react';
import { useAuthStore } from './authStore';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { setAuthenticated, setUnauthenticated } = useAuthStore();

  useEffect(() => {
    // Silent refresh on boot: the httpOnly refresh cookie (if any, and if not
    // expired) is sent automatically by the browser — this is the ONLY way to
    // recover "am I logged in" after a hard page reload, since the access token
    // itself is deliberately never persisted (Phase 1's XSS-mitigation decision).
    fetch('/api/auth/token/refresh/', { method: 'POST', credentials: 'include' })
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((data) => setAuthenticated(data.access))
      .catch(() => setUnauthenticated());
  }, [setAuthenticated, setUnauthenticated]);

  return <>{children}</>;
}

// src/auth/ProtectedRoute.tsx
import { Navigate } from 'react-router';
import { useAuthStore } from './authStore';

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const status = useAuthStore((s) => s.status);
  if (status === 'checking') return null; // or a spinner — never redirect yet
  if (status === 'unauthenticated') return <Navigate to="/login" replace />;
  return <>{children}</>;
}

// src/app/Router.tsx
import { BrowserRouter, Routes, Route } from 'react-router';
import { ProtectedRoute } from '../auth/ProtectedRoute';
import { LoginPage } from '../features/auth-shell/LoginPage';
import { SignupPage } from '../features/auth-shell/SignupPage';
import { SettingsPage } from '../features/settings/SettingsPage';

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route
          path="/settings"
          element={
            <ProtectedRoute>
              <SettingsPage />
            </ProtectedRoute>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}
```

**Why this answers "how does a route guard check auth without touching the httpOnly cookie directly":** it doesn't touch the cookie at all — it can't (that's the point of `httpOnly`). Instead, it relies on the *result* of a request that the browser attaches the cookie to automatically (`credentials: 'include'`), and treats "did that request succeed" as the authentication signal. This is the standard pattern for httpOnly-refresh-cookie architectures — confirmed consistent with Phase 1's own `CookieTokenRefreshView` (`backend/apps/users/auth_views.py`), which already implements exactly this server-side half.

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|---------------|--------|
| `react-router-dom` as the SPA routing package | `react-router` (imports moved, `react-router-dom` removed) | React Router v8 (2026, per reactrouter.com changelog — "weeks old" per STACK.md's own Django-6.0 dating convention) | Install `react-router`, not `react-router-dom`; `react-router/dom` for `RouterProvider` if data/framework mode is ever adopted later (not needed for this phase's declarative-mode usage) |
| Community `stylis-plugin-rtl` package | `@mui/stylis-plugin-rtl` (MUI-owned, versioned with `@mui/material`) | Reflected in MUI's current official RTL docs page as of 2026-07-12 | Prefer the MUI-owned package for this project going forward; both function identically today |

**Deprecated/outdated:**
- `moment-jalaali`/`jalali-moment`: already correctly excluded by STACK.md — Moment.js itself is maintenance-mode only.
- `react-router-dom`: removed entirely as of react-router v8 — do not add it alongside `react-router`.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | The specific Jalali/Gregorian date pairs used in the round-trip test example (1403-12-30 ↔ 2025-03-20, 1404-01-01 ↔ 2025-03-21) are illustrative training-knowledge dates, not independently re-verified via a live `jdatetime` call in this research session | Code Examples — Pattern 2 round-trip tests | If the exact dates are off by one day (plausible given historical Jalali leap-year algorithm disagreements noted in PITFALLS.md), the test as literally transcribed here would fail — but the *test structure and the leap-year-boundary testing strategy itself* is sound regardless; the planner/implementer must run `jdatetime.date(1403, 12, 30).togregorian()` live during implementation to confirm/correct the literal date strings before committing the test |
| A2 | No dedicated Persian-digit-conversion npm package was searched for; the hand-written `toPersianDigits()` utility is recommended purely on the reasoning that the problem is trivial (a 10-character lookup table) | Code Examples — Persian digit conversion | Low risk — even if a maintained package exists, the hand-written version is correct and has zero dependency-maintenance surface; the only downside of being wrong here is "could have saved a few lines by importing something," not a functional gap |
| A3 | `react-router` v8's declarative-mode API surface (`<Routes>`, `<Route>`, `useNavigate`, `<Navigate>`) is unchanged from v7 aside from the import-source split — based on the official upgrade-guide fetch performed this session, not exhaustive testing of every v8 API | Standard Stack / Code Examples — React Router setup | If v8 introduces an undocumented breaking change beyond the package split, the fallback (documented in Alternatives Considered) is dropping to `react-router@7.x` + `react-router-dom@7.18.1`, which has an identical declarative-mode API and satisfies the already-resolved `react@19.2.7` peer requirement (v7's peer dep is only `>=18`) |

## Open Questions (RESOLVED)

1. **Exact Jalali leap-year test dates** (RESOLVED — see Plan 02-01 Task 2)
   - What we know: `jdatetime` correctly implements Jalali leap-year rules (5.3.0, current, actively maintained per PyPI).
   - What's unclear: The exact literal date-string pairs to hardcode in the test suite (see A1).
   - Recommendation: During implementation, run `jdatetime.date(1403, 12, 30)`/`jdatetime.date(1404, 12, 30)` in a real Python shell inside the backend container first, confirm which raises/which doesn't, and use those live-confirmed results as the test's literal values rather than trusting this document's illustrative dates.
   - **Resolution:** Plan 02-01 Task 2 ("Live-confirm leap-year/Nowruz dates and write round-trip tests") implements exactly this recommendation — it live-confirms the exact Jalali/Gregorian date pairs inside the backend container via a real `jdatetime` call before writing any test's literal date strings, rather than trusting this document's illustrative (unverified) dates.

2. **`react-router` v8 vs v7 final choice** (RESOLVED — see Plan 02-03 Task 1)
   - What we know: v8 is installable today and satisfies the project's already-resolved React version; v7 is more battle-tested.
   - What's unclear: Whether v8 has any rough edges specific to this project's usage pattern (declarative mode, no SSR/framework mode) that wouldn't surface until implementation.
   - Recommendation: Start with v8 per this research; if `npm install`/build/dev-server issues arise during implementation, fall back to v7 + `react-router-dom` without re-architecting anything (API surface is identical for this phase's usage).
   - **Resolution:** Plan 02-03 Task 1 pins `react-router@8.2.0` exactly (per its Installation block), with the v7 + `react-router-dom@7.18.1` fallback documented above retained as the contingency if v8-specific issues surface during execution — no re-architecting needed either way since the declarative-mode API surface is identical.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|-------------|-----------|---------|----------|
| Node.js / npm | Installing all frontend packages listed above | ✗ (host shell) / ✓ (Docker) | `node:22-alpine` per `frontend/Dockerfile` | Run `docker compose exec frontend npm install ...` or rebuild the frontend image — the host machine itself has no `node`/`npm` on `PATH` (only `docker` and `python3` were found), matching this project's existing all-Docker workflow (Phase 1 never ran anything outside Compose either) |
| Docker | Running the full stack to verify this phase live | ✓ | 29.1.3 | — |
| PyPI (`jdatetime`) | Backend conversion utility | ✓ (verified via `pypi.org/pypi/jdatetime/json`, version 5.3.0, published 2026-05-19) | 5.3.0 | — |
| npm registry | All frontend package version verification | ✓ (verified live via `registry.npmjs.org` for every package listed in Standard Stack) | — | — |

**Missing dependencies with no fallback:** None — Node/npm's absence on the host has a complete, already-established fallback (Docker), matching Phase 1's own conventions.

## Validation Architecture

### Test Framework

**Backend:**
| Property | Value |
|----------|-------|
| Framework | pytest-django (already configured — `backend/pyproject.toml`, `backend/conftest.py`) |
| Config file | `backend/pyproject.toml` (`[tool.pytest.ini_options]`) |
| Quick run command | `docker compose exec backend pytest apps/core/tests/test_dates.py apps/users/tests/test_settings.py -x` |
| Full suite command | `docker compose exec backend pytest` |

**Frontend (Wave 0 gap — nothing installed yet):**
| Property | Value |
|----------|-------|
| Framework | Vitest 4.1.10 + React Testing Library 16.3.2 (none installed today) |
| Config file | none — needs `frontend/vitest.config.ts` (or a `test` block added to `frontend/vite.config.ts`) plus a `frontend/src/test/setup.ts` importing `@testing-library/jest-dom` |
| Quick run command | `docker compose exec frontend npx vitest run <file>` (once configured) |
| Full suite command | `docker compose exec frontend npx vitest run` |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|---------------------|--------------|
| LOCALE-01 | User can switch UI language fa/en | component (RTL/user-event: click toggle, assert translated string changes) | `npx vitest run src/features/locale/LanguageToggle.test.tsx` | ❌ Wave 0 |
| LOCALE-01 | Locale persists pre-login (localStorage) and syncs post-login (`UserSettings.locale`) | integration (backend: PATCH settings; frontend: mock API, assert `i18n.changeLanguage` called with server value) | `pytest apps/users/tests/test_settings.py::test_patch_locale` / `npx vitest run src/features/settings/SettingsPage.test.tsx` | ❌ Wave 0 (both) |
| LOCALE-02 | UI renders RTL in fa, LTR in en | component (assert `document.documentElement.dir` and a MUI component's computed style/DOM order flip) | `npx vitest run src/features/locale/LocaleProvider.test.tsx` | ❌ Wave 0 |
| LOCALE-03 | Dates display Jalali in fa (default), Gregorian in en, manual toggle works | backend unit (round-trip/leap-year, see Pattern 2) + component (DatePicker renders correct calendar) | `pytest apps/core/tests/test_dates.py` / `npx vitest run src/lib/date/dateAdapter.test.ts` | ❌ Wave 0 (both) |
| LOCALE-04 | User sets default currency (curated list), used later for aggregates | backend integration (PATCH settings, assert stored value + `choices=` rejects invalid codes) + component (Settings page Select renders exactly 4 options) | `pytest apps/users/tests/test_settings.py::test_patch_default_currency` / `npx vitest run src/features/settings/SettingsPage.test.tsx` | ❌ Wave 0 (both) |

### Sampling Rate
- **Per task commit:** backend — `pytest apps/core/tests/test_dates.py apps/users/tests/test_settings.py`; frontend — `npx vitest run <touched-file>.test.tsx`
- **Per wave merge:** full suites (`pytest`, `npx vitest run`) both green
- **Phase gate:** Full suite green before `/gsd-verify-work`, plus a manual live check (per UI-SPEC's checker sign-off convention): toggle language/calendar/currency in a real browser against the live Compose stack, confirm no console errors and correct visual RTL mirroring per UI-SPEC's mirroring-rules table.

### Wave 0 Gaps
- [ ] `frontend/vitest.config.ts` (or `vite.config.ts` `test` block) — Vitest not configured at all today
- [ ] `frontend/src/test/setup.ts` — jest-dom matchers, any global test mocks (e.g. `matchMedia` polyfill MUI sometimes needs under jsdom)
- [ ] `frontend/package.json` `"test"` script (`vitest run`) — doesn't exist yet
- [ ] `backend/apps/users/tests/test_settings.py` — new file for the `/api/users/me/settings/` endpoint (GET/PATCH, choices validation, auth-required 401 case)
- [ ] `backend/apps/core/tests/test_dates.py` — new file per Pattern 2 above
- [ ] Framework install: `npm install -D vitest @testing-library/react @testing-library/jest-dom @testing-library/user-event jsdom` (see Installation block above for exact versions)

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|----------------|---------|-------------------|
| V2 Authentication | Indirect (reuses Phase 1) | No new auth mechanism this phase — `/settings` route guard is a UX convenience only; real enforcement is DRF's `IsAuthenticated` on `UserSettingsView`, already covered by Phase 1's JWT bridge |
| V3 Session Management | Indirect (reuses Phase 1) | httpOnly/Secure/SameSite refresh cookie already implemented in Phase 1; this phase adds no new session-state handling beyond the silent-refresh-on-boot read pattern |
| V4 Access Control | Yes | `UserSettingsView.get_object()` always returns `request.user.settings` — never accepts a user ID param, structurally preventing any cross-user access (no IDOR surface exists for this endpoint by construction) |
| V5 Input Validation | Yes | `choices=` constraints on `locale`/`calendar_pref`/`default_currency` (DRF `ModelSerializer` auto-validates against `choices`); `JalaliDateField.to_internal_value` catches invalid Jalali dates and raises `ValidationError`, never a raw 500 |
| V6 Cryptography | No | No new cryptographic operations this phase |

### Known Threat Patterns for this stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|----------------------|
| IDOR on a settings-like endpoint (guessing another user's settings ID) | Elevation of Privilege | Not applicable by construction here — `UserSettingsView` never takes an ID param, only ever resolves `request.user.settings`; this is a stronger guarantee than typical `IsOwner`-permission-based IDOR prevention used elsewhere in this codebase |
| Invalid/malicious date string causing a 500 instead of a 400 | Denial of Service (minor) | `JalaliDateField`'s explicit `try/except ValueError` → `ValidationError` translation (Pattern 2 above) — never let `jdatetime`'s raw `ValueError` propagate to DRF's default exception handler as an unhandled 500 |
| XSS via unescaped translation strings | Tampering | `react-i18next`'s `interpolation.escapeValue: false` is safe specifically because React already escapes JSX text content by default — this is standard/correct for React (unlike vanilla JS templating), not a vulnerability; do not use `dangerouslySetInnerHTML` with translated strings without separately sanitizing, since that would bypass React's own escaping |

## Sources

### Primary (HIGH confidence)
- `registry.npmjs.org/<package>/latest` — live version verification, 2026-07-12, for every package in Standard Stack (`@mui/material`, `@mui/icons-material`, `@emotion/*`, `stylis`, `@mui/stylis-plugin-rtl`, `stylis-plugin-rtl`, `react-i18next`, `i18next`, `i18next-browser-languagedetector`, `react-multi-date-picker`, `react-date-object`, `@tanstack/react-query`, `react-hook-form`, `zod`, `@hookform/resolvers`, `react-router`, `react-router-dom`, `@fontsource-variable/vazirmatn`, `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event`, `jsdom`, `@vitest/ui`, `msw`)
- `pypi.org/pypi/jdatetime/json` — jdatetime 5.3.0, published 2026-05-19
- `mui.com/material-ui/customization/right-to-left` (via WebFetch, 2026-07-12) — official RTL setup pattern, confirms `@mui/stylis-plugin-rtl` as MUI's current documented package
- `reactrouter.com/upgrading/v7` (via WebFetch, 2026-07-12) — official v8 migration guide, confirms `react-router-dom` removal and `react-router`/`react-router/dom` import split
- `fontsource.org/docs/getting-started/variable` (via WebSearch, 2026-07-12) — confirms variable-font packages register as `"<Name> Variable"` in CSS, not the bare font name
- Direct repo reads (this session): `backend/apps/users/models.py`, `backend/apps/core/models.py`, `backend/apps/core/viewsets.py`, `backend/apps/core/permissions.py`, `backend/apps/users/auth_views.py`, `backend/apps/users/urls.py`, `backend/config/urls.py`, `backend/config/settings/base.py`, `backend/apps/users/admin.py`, `backend/apps/core/tests/test_isolation.py`, `backend/apps/users/tests/factories.py`, `backend/conftest.py`, `frontend/package.json`, `frontend/src/App.tsx`, `frontend/src/main.tsx`, `frontend/Dockerfile`, `frontend/package-lock.json` (confirms `react@19.2.7`/`react-dom@19.2.7` already resolved)

### Secondary (MEDIUM confidence)
- `research/STACK.md`, `research/ARCHITECTURE.md`, `research/PITFALLS.md`, `research/SUMMARY.md` (project-level research, 2026-07-10) — baseline recommendations this document extends/corrects in two places (RTL plugin package, react-router major version)

### Tertiary (LOW confidence, needs validation)
- The specific Jalali leap-year test dates in Pattern 2's code example (see Assumptions Log A1) — illustrative only, must be live-confirmed during implementation

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — every version live-verified against npm registry/PyPI this session, not carried over from training data
- Architecture (RTL wiring, route guard, date-adapter patterns): HIGH — RTL pattern directly sourced from current official MUI docs; route-guard pattern is standard for httpOnly-refresh-cookie architectures and consistent with Phase 1's own already-implemented server-side half
- Pitfalls: HIGH — directly extends `research/PITFALLS.md` Pitfall 4 (Jalali) and Pitfall 8 (RTL), both already MEDIUM-HIGH/HIGH confidence in that document, plus two newly-identified pitfalls (auth-state-on-reload race, font-family naming) specific to this phase's actual implementation

**Research date:** 2026-07-12
**Valid until:** 2026-08-11 (30 days — frontend package versions move fast; re-verify exact versions at implementation time if this phase is planned/executed significantly later, especially `react-router` given its v8 is a brand-new major)
