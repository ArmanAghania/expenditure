# Phase 1: Infrastructure & Multi-Tenant Foundation - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-07-11
**Phase:** 01-infrastructure-multi-tenant-foundation
**Areas discussed:** Sign-up policy, Deployment target, Admin panel exposure, Email delivery

---

## Sign-up Policy

| Option | Description | Selected |
|--------|-------------|----------|
| Open self-signup | Anyone with the link can sign up with email/password — matches "shippable to production for many users" goal | ✓ |
| Admin-created only | User creates accounts manually — simpler, no spam/abuse surface for a personal tool with just one user today | |

**User's choice:** Open self-signup

**Follow-up — email verification requirement:**

| Option | Description | Selected |
|--------|-------------|----------|
| Verification required | Must click emailed link before first login | ✓ |
| Verification optional | Can log in immediately, nagged to verify later | |

**User's choice:** Verification required

---

## Deployment Target

| Option | Description | Selected |
|--------|-------------|----------|
| Local only for now | docker compose up on own machine, plain HTTP, localhost — no domain/HTTPS yet | ✓ |
| Real domain + HTTPS from day 1 | Self-hosted on VPS/home server with reverse proxy + Let's Encrypt from Phase 1 | |

**User's choice:** Local only for now

**Follow-up — Compose file structure despite local-only deployment:**

| Option | Description | Selected |
|--------|-------------|----------|
| Set up all three now (base/override/prod) | Ready for future deployment without restructuring later | ✓ |
| Just dev for now | Single docker-compose.yml, add prod overlay later | |

**User's choice:** Set up all three now — per research recommendation, avoids a painful later restructure.

---

## Admin Panel Exposure

| Option | Description | Selected |
|--------|-------------|----------|
| Enabled, superuser-only, non-default path | Useful for direct data inspection/fixes during early development | ✓ |
| Disabled entirely | All data access goes through the app's own UI/API | |

**User's choice:** Enabled, superuser-only, non-default path

**Notes:** Given Pitfalls research flags Django admin as the top multi-tenant data-leak vector (unscoped querysets exposing other users' data in dropdowns), any admin-registered model must still enforce owner-scoping in its ModelAdmin — the non-default path is an additional obscurity measure, not a substitute for real scoping.

---

## Email Delivery

| Option | Description | Selected |
|--------|-------------|----------|
| Real SMTP provider now | Emails actually deliver even in early local use — needs API key/creds now | |
| Local dev catch-all (Mailpit) + configurable prod SMTP | View emails in a web UI locally, no real provider needed yet; wire real SMTP via env vars for deployment | ✓ |

**User's choice:** Local dev catch-all (Mailpit) + configurable prod SMTP

---

## Claude's Discretion

- Exact non-default admin URL path/slug
- Specific Django/DRF project layout and app names beyond what ARCHITECTURE.md already specifies
- Exact Mailpit image/version and Compose service configuration
- Password reset token/link expiry duration and email verification link expiry duration

## Deferred Ideas

- Real production SMTP provider selection (Mailgun vs Postmark vs SES vs self-hosted) — deferred until actual deployment
- Real domain, reverse proxy (Caddy/Traefik), and HTTPS/Let's Encrypt setup — deferred until the user actually deploys beyond local use
