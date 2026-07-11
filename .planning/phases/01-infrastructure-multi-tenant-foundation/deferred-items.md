# Deferred Items — Phase 1

Items observed during execution that are out of scope for the current plan and
intentionally not fixed inline.

## From Phase Verification (01-VERIFICATION.md)

- **Prod Compose overlay's `backend` service cannot reach Docker `healthy` status**:
  `prod.py`'s `SECURE_SSL_REDIRECT = True` (added by the code-review fix for WR-01) makes
  Django 301-redirect the plain-HTTP Compose healthcheck (`http://localhost:8000/healthz/`)
  to HTTPS, which then fails a TLS handshake against gunicorn's plain-HTTP listener and
  times out — so `docker-compose.prod.yml`'s `backend` container is marked `unhealthy`
  indefinitely under `docker compose -f docker-compose.yml -f docker-compose.prod.yml up`.
  Not fixed inline because CONTEXT.md D-03 explicitly defers real prod deployment (local-only
  for now) and this doesn't affect any ROADMAP success criterion (scoped to the default dev
  `docker compose up` path, which passes cleanly). Recommendation: when prod deployment is
  actually pursued, add `SECURE_REDIRECT_EXEMPT = [r"^healthz/$"]` to `prod.py` (or point the
  Compose healthcheck at an HTTPS-aware check once real TLS termination exists via a reverse
  proxy) before relying on this overlay.

## From Plan 01-04

- **`UnorderedObjectListWarning` on paginated list endpoints**: `OwnedModel` (and therefore
  `ExampleOwnedRecord`) defines no default `Meta.ordering`, so DRF's `PageNumberPagination`
  warns that pagination may yield inconsistent results across pages without an explicit
  order. Observed during live isolation verification (harmless with 1 row, would matter with
  many rows across pages). Not fixed here because `01-RESEARCH.md`'s Pattern 3 interface
  block for `OwnedModel`/`OwnedQuerySet`/`OwnedManager` is locked "exactly as specified" for
  downstream phases to copy verbatim, and default ordering is domain-specific anyway (e.g.
  `Transaction` will naturally order by `-date`, `Cheque` by due date, etc.). Recommendation:
  each concrete `OwnedModel` subclass in Phase 3+ should set its own `Meta.ordering`
  appropriate to that domain; revisit adding a generic `ordering = ["-created_at"]` fallback
  to the abstract base only if this becomes a recurring paper-cut across phases.
