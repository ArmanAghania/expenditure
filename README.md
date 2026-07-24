<div align="center">

# Expenditure

**A bilingual (فارسی / English), RTL-first personal finance tracker — built around the calendar and currency people actually think in.**

Track accounts, cheques, installments, and assets, and get one trustworthy answer to *"how much money do I actually have, and where is it going?"* — in Jalali **or** Gregorian, in Rial **or** any currency you hold.

[![Django](https://img.shields.io/badge/Django-5.2-092E20?logo=django&logoColor=white)](https://www.djangoproject.com/)
[![DRF](https://img.shields.io/badge/DRF-3.17-A30000)](https://www.django-rest-framework.org/)
[![React](https://img.shields.io/badge/React-19-20232A?logo=react&logoColor=61DAFB)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![MUI](https://img.shields.io/badge/MUI-9-007FFF?logo=mui&logoColor=white)](https://mui.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Docker](https://img.shields.io/badge/Docker_Compose-ready-2496ED?logo=docker&logoColor=white)](https://docs.docker.com/compose/)

<br/>

![Expenditure — the almanac dashboard](docs/screenshots/dashboard.jpg)

<sub>The "Ledger Almanac" dashboard — net-worth headline, movers, and composition (demo data).</sub>

</div>

---

## Overview

Expenditure is a full-stack personal-finance application designed for people who live between two calendars and manage money across multiple currencies and asset classes. It brings **accounts, transactions, cheques, recurring bills & installments, receipts, investable assets (gold, crypto, stocks, currency), net-worth valuation, savings goals, spend prediction, and gamification** under one owner-scoped roof.

Two guarantees run through the entire codebase:

- **Money is never approximated.** Every amount is a `Decimal`, and exchange rates are *snapshotted at write time* — historical reports reflect the rate that was true when the money moved, never a rate joined in live.
- **Dates are stored once, shown either way.** The database stores Gregorian dates only; Jalali conversion happens strictly at the API/UI boundary (`jdatetime` on the server, `react-multi-date-picker` on the client), so there is a single source of truth and full RTL + Persian-digit parity on every surface.

The current UI is the **"Ledger Almanac"** design system — a Persian financial-almanac identity (illuminated-manuscript palette, serif figures, dense ledger tables, a signature radial **YearWheel**, and a restrained GSAP motion layer) with **light + dark themes**, honored `prefers-reduced-motion`, and WCAG-AA contrast.

## Screenshots

<div align="center">

**Net-worth composition & the Jalali YearWheel** — every asset class (accounts, currency, gold, crypto, TSE, manual assets) plus cheque receivables/liabilities, with income/spend charted around the financial year.

![Net-worth composition and the Jalali YearWheel](docs/screenshots/net-worth-composition.jpg)

<sub>Right-to-left layout, Persian digits, gold-assay figures, and an accessible tabular fallback for the radial chart. Amounts shown are seeded demo data.</sub>

</div>

## Features

| Area | What it does |
|------|--------------|
| **Accounts** | Multi-currency accounts with running balances; archive-based lifecycle (no destructive delete). |
| **Categories & Income sources** | Owner-scoped expense/income taxonomy; in-use categories are protected from deletion. |
| **Transactions & Transfers** | Income / expense / transfer entries with FX snapshotting, notes, and receipt attachments; rich filtering and infinite scroll. |
| **Cheques** | Issued & received cheques with a proper state machine — pending → cashed / bounced / cancelled — plus client-derived *overdue*, and bounced-cheque follow-ups. |
| **Recurring & Installments** | Bills and fixed-count installment plans. A daily task materializes per-period **occurrences**; marking one paid creates exactly one linked ledger transaction (double-pay blocked). |
| **Documents** | Receipt/attachment storage via an S3-compatible object store. |
| **Assets** | Gold, crypto, TSE stocks, currency holdings, and manual assets. A **shared price catalog** (prices are the same for everyone) + owner-scoped holdings; external price fetches happen only in background tasks, with a visible **stale-price** indicator. |
| **Net worth & Export** | Composition across accounts, assets, and cheque receivables/liabilities; data export with dual (Jalali + Gregorian) dates and Excel-safe encoding. |
| **Goals** | Savings goals with progress tracking. |
| **Spend prediction** | Forward-looking spend forecast (predicted vs. actual). |
| **Gamification** | Points, streaks, and earned badges — opt-out aware. |
| **Notifications** | An **Event → Dispatcher → Channel** pipeline delivering to in-app, email, and Telegram, with graceful degradation when a channel isn't configured. |

## Tech Stack

**Backend** — Python 3.13 · Django 5.2 · Django REST Framework 3.17 · SimpleJWT · django-allauth (headless) · Celery 5.6 + django-celery-beat · jdatetime · psycopg 3 · boto3

**Frontend** — React 19 · TypeScript 5.6 · Vite 6 · MUI 9 + `@mui/x-charts` · TanStack Query 5 · React Router 8 · GSAP 3 (`@gsap/react`) · React Hook Form · i18next · react-multi-date-picker · Vitest 4

**Infrastructure** (all via Docker Compose)
- **PostgreSQL** — primary datastore
- **[Valkey](https://valkey.io/)** — Redis-protocol-compatible broker/cache (BSD-3, chosen over Redis after its relicensing)
- **[SeaweedFS](https://github.com/seaweedfs/seaweedfs)** — S3-gateway object storage (Apache-2.0, chosen over MinIO/Garage on licensing grounds)
- **Mailpit** — local SMTP capture for email during development

## Architecture Highlights

- **Money & FX** — `DecimalField` everywhere; rates snapshotted per write and never live-joined for historical reporting.
- **Calendar boundary** — Gregorian in the database; Jalali only at the display edge. One source of truth, full RTL/Persian-digit parity.
- **Multi-tenancy** — shared-schema, row-level isolation via an `owner` foreign key and scoped managers/querysets (not schema-per-tenant).
- **Assets** — unscoped shared price catalog + owner-scoped holdings; all external price fetches confined to Celery tasks, never the request path.
- **Notifications** — reminder-producing features only ever emit a `NotificationEvent`; a dispatcher fans it out to channel adapters.
- **UI** — a themed evolution of MUI (not a re-platform): almanac theme + restyled primitives + a reduced-motion-guarded GSAP layer + the custom `YearWheel` (with an accessible tabular fallback).

## Getting Started

### Prerequisites

- [Docker](https://docs.docker.com/get-docker/) and Docker Compose

### Quickstart

```bash
# 1. Clone
git clone git@github.com:ArmanAghania/expenditure.git
cd expenditure

# 2. Create your local env file (gitignored) and adjust as needed
cp .env.example .env

# 3. Bring the whole stack up (migrations run automatically)
docker compose up -d

# 4. Create a superuser (interactive)
docker compose exec backend python manage.py createsuperuser
```

Then open:

| Service | URL |
|---------|-----|
| **Frontend** (Vite dev server) | http://localhost:5173 |
| **API** (Django) | http://localhost:8000 |
| **Mailpit** (captured dev email) | http://localhost:8025 |

> **Note:** `docker compose up -d` starts every service, including the Celery **worker** and **beat** scheduler. Those are required for recurring-occurrence materialization, reminders, live asset pricing, and gamification — if they aren't running, those features won't tick.

### Environment

Copy `.env.example` → `.env` and set values as needed. Secrets (`SECRET_KEY`, `TELEGRAM_BOT_TOKEN`, SMTP credentials, a private `ADMIN_URL`) belong **only** in `.env` (gitignored) — never committed. The Telegram channel degrades gracefully when unconfigured; email is captured by Mailpit in development.

### Sample data

To explore the app fully populated, seed roughly a year of realistic activity for a user (idempotent and fully removable):

```bash
# Seed ~14 months of accounts, transactions, cheques, recurring bills,
# assets + valuations, goals, and gamification for an existing user
docker compose exec backend python manage.py seed_demo --email you@example.com

# Remove only the demo data (leaves real data intact)
docker compose exec backend python manage.py seed_demo --email you@example.com --wipe
```

## Development

The toolchain runs inside the containers:

```bash
# Backend tests
docker compose exec backend pytest -q

# Frontend tests + type-check
docker compose exec frontend npx vitest run
docker compose exec frontend npx tsc --noEmit

# Production frontend build
docker compose exec frontend npx vite build
```

### Project structure

```
expenditure/
├── backend/                 # Django + DRF
│   ├── apps/                # accounting, assets, cheques, recurring, documents,
│   │                        #   goals, predictions, gamification, notifications,
│   │                        #   reporting, users, core
│   ├── config/              # settings (base/dev/prod), celery, urls
│   └── requirements/        # base.txt / dev.txt / prod.txt
├── frontend/                # React + TypeScript + Vite
│   └── src/
│       ├── app/             # AppBar, NavRail, Router (shell)
│       ├── components/almanac/  # design-system primitives (LedgerTable, YearWheel, …)
│       ├── features/        # per-domain screens (transactions, cheques, assets, …)
│       ├── lib/             # api clients, money (Decimal), date (Jalali) helpers
│       ├── theme/           # almanac MUI theme + light/dark tokens
│       └── motion/          # GSAP layer (reduced-motion guarded)
├── docker-compose.yml       # base stack
└── docker-compose.override.yml  # dev overrides (hot reload, ports)
```

## Roadmap

- **v1.0 (shipped)** — the full data platform: infrastructure & multi-tenancy, locale/calendar/RTL foundation, accounts & categories, transactions & reporting, notifications, cheques & installments, document storage, asset foundation, live market pricing, net-worth & export, goals & prediction, gamification.
- **v1.1 (current)** — the **"Ledger Almanac"** UI/UX overhaul: almanac design system, signature primitives + YearWheel, re-composed dashboard and all screens, the app shell (nav rail, Settings, auth), a light "ivory paper" theme, and an accessibility/RTL/reduced-motion pass.

## License

This project has not yet declared a license. Until a `LICENSE` file is added, all rights are reserved by the author.

---

<div align="center">
Built with care for two calendars and every currency. 🗓️
</div>
