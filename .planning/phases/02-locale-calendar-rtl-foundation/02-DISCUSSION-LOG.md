# Phase 2: Locale, Calendar & RTL Foundation - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-07-12
**Phase:** 02-locale-calendar-rtl-foundation
**Areas discussed:** Locale switching & persistence, Persian numeral display, Default currency scope, Jalali/Gregorian toggle scope

---

## Locale Switching & Persistence

| Option | Description | Selected |
|--------|-------------|----------|
| Header toggle, browser-detected default pre-login | Persistent fa/en toggle everywhere including signup/login; browser Accept-Language default pre-login, localStorage/cookie remembered; syncs to UserSettings.locale after login | ✓ |
| Settings-page only, fixed default pre-login | Language only changeable after login; signup/login always shown in one fixed default language | |

**User's choice:** Header toggle, browser-detected default pre-login

---

## Persian Numeral Display

| Option | Description | Selected |
|--------|-------------|----------|
| Persian digits (۰۱۲۳) | Matches how most Iranian apps and native Persian text display numbers | ✓ |
| Latin digits (0123) | Simpler, avoids parsing/input ambiguity | |

**User's choice:** Persian digits (۰۱۲۳)

---

## Default Currency Scope

| Option | Description | Selected |
|--------|-------------|----------|
| Short curated list (IRR/USD/EUR/gold) | Matches actually-described asset types, easy to extend later | ✓ |
| Full ISO 4217 currency list | Every standard world currency selectable | |

**User's choice:** Short curated list (Recommended)

---

## Jalali/Gregorian Calendar Toggle Scope

| Option | Description | Selected |
|--------|-------------|----------|
| Strict account setting | UserSettings.calendar_pref always applies everywhere consistently | ✓ |
| Per-session override allowed | Quick toggle can temporarily show the other calendar without changing saved default | |

**User's choice:** Strict account setting (Recommended)

---

## Claude's Discretion

- Exact visual placement/styling of header locale/calendar/currency controls
- localStorage vs. cookie for pre-login language persistence
- Exact gold-equivalent currency code/label in the curated currency list
- Specific RTL CSS / date-picker library wiring details (already directed by research/STACK.md)

## Deferred Ideas

None — discussion stayed within Phase 2 scope.
