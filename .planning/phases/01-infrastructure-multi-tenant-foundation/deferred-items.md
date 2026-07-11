# Deferred Items — Phase 1

Items observed during execution that are out of scope for the current plan and
intentionally not fixed inline.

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
