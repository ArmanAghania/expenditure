# Phase 1: Infrastructure & Multi-Tenant Foundation - Context

**Gathered:** 2026-07-11
**Status:** Ready for planning

<domain>
## Phase Boundary

The full stack (Django, React, PostgreSQL, Valkey, Celery worker+beat, SeaweedFS) runs reproducibly via Docker Compose from a cold start. Users can sign up, verify their email, log in, stay logged in, log out, and reset a forgotten password. Every user's data is completely isolated from every other user's, even though only one real user exists today.

</domain>

<decisions>
## Implementation Decisions

### Sign-up Policy
- **D-01:** Sign-up is open self-signup (not admin-created accounts) — matches the project's "shippable to production for many users" goal (AUTH-01).
- **D-02:** Email verification is required before first login — unverified accounts cannot access the app. This also gives higher confidence that the address used for bill/cheque/installment reminders (Phase 5+) is real.

### Deployment Target
- **D-03:** Running locally only for now (plain HTTP, localhost) — no real domain or HTTPS/reverse-proxy setup yet.
- **D-04:** Despite being local-only today, set up the full three-file Docker Compose structure now: `docker-compose.yml` (base, all services) + `docker-compose.override.yml` (dev, auto-loaded — e.g. bind mounts, debug settings) + `docker-compose.prod.yml` (prod overlay — unused today but present and ready, per research's recommendation to avoid a painful restructure later).

### Admin Panel Exposure
- **D-05:** Django admin is enabled, restricted to superuser accounts only, and served at a non-default path (not `/admin/`) rather than disabled entirely — useful for the user to inspect/fix their own data directly during early development.
- **D-06:** Given Pitfalls research flags the admin panel as the single most dangerous multi-tenant data-leak vector (unscoped `ModelChoiceField` dropdowns exposing other users' data), any admin-registered model must still enforce owner-scoping in its `ModelAdmin` (e.g. scoped `get_queryset`), not rely on obscurity of the URL path alone.

### Email Delivery
- **D-07:** Local dev uses a Mailpit container added to Docker Compose — catches all outgoing mail (verification, password reset) and exposes a web UI to view them, no real SMTP needed for local development.
- **D-08:** Production email sending is via a configurable SMTP backend (env-var driven: host/port/user/password/TLS) so a real provider (e.g. Mailgun, Postmark, SES, or a self-hosted relay) can be plugged in later without code changes — provider itself is not chosen now, deferred until actual deployment.

### Claude's Discretion
- Exact non-default admin URL path/slug.
- Specific Django/DRF project layout and app names beyond what ARCHITECTURE.md already specifies.
- Exact Mailpit image/version and its Compose service configuration.
- Password reset token/link expiry duration and email verification link expiry duration.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Project Context & Scope
- `.planning/PROJECT.md` — core value, full requirement set, key architectural decisions (Decimal money, multi-tenancy, Jalali dates, object storage choice)
- `.planning/REQUIREMENTS.md` — v1 requirement definitions; this phase covers INFRA-01, AUTH-01 through AUTH-05
- `.planning/ROADMAP.md` — Phase 1 goal, success criteria, dependency position (first phase, nothing upstream)

### Research (already decided the architecture — do not re-litigate)
- `.planning/research/STACK.md` — Django 5.2 LTS, DRF 3.17, PostgreSQL 17, Valkey 8.1 (not Redis), Celery 5.6 + django-celery-beat, SeaweedFS (not MinIO/Garage), django-allauth headless + djangorestframework-simplejwt (httpOnly refresh cookie, never localStorage)
- `.planning/research/ARCHITECTURE.md` — Django app decomposition, `OwnedModel` base + scoped manager pattern for multi-tenancy, Docker Compose service topology (base+override+prod merge pattern), build-order rationale
- `.planning/research/PITFALLS.md` — money-as-Decimal convention, multi-tenant leak vectors (admin panel specifically), Docker Compose health-check/cold-start pitfalls — all directly relevant to this phase
- `.planning/research/SUMMARY.md` — cross-document synthesis and Phase 1 rationale/acceptance framing

</canonical_refs>

<code_context>
## Existing Code Insights

Greenfield project — no existing code to scout. This phase establishes the patterns (owner-scoped base model/manager, Decimal money convention, Compose file structure) that all later phases will follow and reuse.

</code_context>

<specifics>
## Specific Ideas

- Mailpit (not MailHog or a real provider) specifically requested for local dev email catching.
- Admin path must be non-default (not `/admin/`) as a light obscurity measure on top of superuser-only access.
- Three-file Compose structure (base/override/prod) should exist from this phase even though prod is unused today, so Phase-1-era services don't need restructuring when real deployment happens later.

</specifics>

<deferred>
## Deferred Ideas

- Real production SMTP provider selection (Mailgun vs Postmark vs SES vs self-hosted) — deferred until actual deployment; only the configurable env-var-driven SMTP backend is built now.
- Real domain, reverse proxy (Caddy/Traefik), and HTTPS/Let's Encrypt setup — deferred until the user actually deploys beyond local use; `docker-compose.prod.yml` exists as a skeleton but isn't exercised yet.

None — discussion stayed within Phase 1 scope otherwise.

</deferred>

---

*Phase: 01-infrastructure-multi-tenant-foundation*
*Context gathered: 2026-07-11*
