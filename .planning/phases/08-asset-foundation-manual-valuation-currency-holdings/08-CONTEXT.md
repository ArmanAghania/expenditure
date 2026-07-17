# Phase 8: Asset Foundation — Manual Valuation & Currency Holdings - Context

**Gathered:** 2026-07-17
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 8 delivers the **asset foundation**: the shared price-catalog + owner-scoped-holdings data model, plus two concrete asset types and the reusable stale-price mechanism, that Phase 9's live gold/crypto/TSE pricing will plug into without a re-architecture.

**In scope (ASSET-02, ASSET-05, ASSET-06):**
- Foreign-currency **holdings** as first-class investment positions (quantity of USD/EUR held, valued live in IRR), refreshed periodically (ASSET-02).
- **Manually-valued assets** (real estate, vehicles, "other") with user-updated valuations kept as dated history (ASSET-05).
- A visible **stale-price indicator** mechanism when a price source is unavailable/old, never a blank/zero value or a crash (ASSET-06).
- The **shared, unscoped price catalog** (append-only price snapshots) + **source-adapter interface** + **per-source Celery refresh task** that Phase 9 extends.
- One **live free-market FX adapter** (tgju-style) proving the end-to-end pipeline for currency.

**Out of scope (belongs to later phases — do NOT build here):**
- Gold / crypto / Tehran Stock Exchange (بورس) live pricing → **Phase 9** (ASSET-01/03/04). Keep the `Asset`/catalog model generic so Phase 9 adds these kinds/sources with no migration churn.
- Net-worth aggregation screen + historical net-worth trend → **Phase 10** (NETW-01/02). Phase 8 only *produces* the valued holdings + valuation history Phase 10 consumes.
- Buying/selling assets wired to account cash flows (an asset purchase debiting a spendable Account) — not in ASSET-02/05/06; note as a future idea.
</domain>

<decisions>
## Implementation Decisions

### Currency holding vs Account (Fork 1)
- **D-01:** A foreign-currency holding is a **NEW, distinct owner-scoped `Asset` entity**, NOT derived from Phase-3 Accounts. Accounts stay spendable money containers; Assets are investment positions. Rationale: lets us track quantity + cost basis + gain/loss cleanly, keeps one unified asset model for Phase 9's gold/crypto/TSE, and avoids bending asset semantics around Account. Phase-3 foreign-currency Accounts are untouched.
- **D-02:** The `Asset` model is **generic by design** — a `kind` discriminator (Phase 8: `currency`, `manual`) + a `symbol`/identity + `quantity` + optional `cost_basis`/`cost_currency`. Phase 9 adds `gold`/`crypto`/`tse` kinds and their source adapters against this same model without a schema rewrite.
- **D-03:** Currency-holding value is derived, never stored as a live-joined figure on the row at read time in a way that rewrites history: `value_irr = quantity × latest_catalog_rate(symbol→IRR)`; `gain = value_irr − cost_basis(converted)`. The **rate used is snapshot-safe** — historical valuation must be reconstructable from snapshotted rates (see D-11), not from whatever the catalog says today.

### FX source & refresh scope (Fork 2)
- **D-04:** Phase 8 builds the **full pipeline**: shared price catalog + source-adapter interface + per-source Celery refresh task + stale tracking, AND wires **ONE live free-market FX adapter** (tgju.org-style USD/EUR→IRR) so ASSET-02's "periodically-refreshed" is genuinely met and the Phase-9 plug-in pipeline is proven end-to-end.
- **D-05:** The rate tracked is the **FREE-MARKET rate** (tgju/bonbast style — the rate Iranians actually transact at), NOT the CBI "official" rate. The two diverge massively; using the official rate would make valuations wrong for the user's context.
- **D-06:** The FX adapter is treated as a **fragile scraper**, per PITFALLS.md Pitfall 5 — behind the adapter interface with per-source health (`last_successful_fetch_at`, `last_price`, `is_stale`), exponential backoff + jitter, capped retries, and graceful degradation to last-known value. A fetch failure NEVER blanks the value or crashes; it degrades to stale (D-09).
- **D-07:** **Manual rate override** is always available as a fallback/seed — the user (or admin) can enter a rate by hand, and the catalog + stale logic treat it like any other snapshot. This de-risks the scraper and lets the app work if the source is down.
- **D-08:** External fetches happen **only in Celery tasks**, never in the request/response path (locked project constraint). One task **per source** (not a monolith looping all sources), idempotent upsert on a natural key `(source, symbol, interval-rounded timestamp)` per PITFALLS.md Pitfall 6.

### Stale-price mechanism (Fork 4)
- **D-09:** A price is **stale when its last successful fetch is older than a configurable threshold (default ~24h) OR the last fetch attempt failed.** Age-based, not failure-only — so a source that silently returns an old value, or one nobody has refreshed, still surfaces as stale. Driven by per-source `last_successful_fetch_at`.
- **D-10:** Stale is surfaced as a **small per-holding / per-asset badge** (e.g. "rate from 2 days ago") next to the value, and **the last-known value is still shown** (never blank/zero). This is the reusable mechanism every Phase-9 source reports through — per-source attribution, not a vague global banner.

### Manual asset valuation (Fork 3)
- **D-11:** Manual-asset value updates are stored as **dated valuation snapshots** (append-only: value + currency + as-of date + optional note); "current value" = the latest snapshot. Matches the snapshot-at-write-time rule (PITFALLS.md Pitfall 2), gives Phase 10 real net-worth-over-time history, and preserves the appraisal audit trail. Same snapshot discipline applies to the FX catalog (append-only price snapshots), so any past date's picture is reconstructable.

### Valuation currency / net-worth pivot
- **D-12:** Internal canonical valuation pivots through **IRR** (every asset resolvable to an IRR value via the catalog / its own valuation currency), then **display-converts to the user's `default_currency`** (Phase 2 `UserSettings.default_currency`, LOCALE-04) at the display boundary via the existing `formatMoney` path — consistent with how the rest of the app already handles multi-currency display. Phase 10 does the cross-asset net-worth sum on top of this.

### Money & precision (locked project-wide, restated for assets)
- **D-13:** Every monetary/quantity/rate column is `DecimalField` with explicit precision — asset `quantity`, `cost_basis`, catalog rates, valuation snapshots. Never `FloatField` / JS `number` in the pipeline (PITFALLS.md Pitfall 1). Mirror Phase-3 Account's `DecimalField(max_digits=20, decimal_places=3)` precision ceiling unless a column needs more (FX rates may need more decimal places — planner/researcher to confirm).

### Claude's Discretion
- Exact table/model names, serializer/viewset breakdown, and the precise adapter interface signature — planner + researcher decide (mirror existing `apps/core` + `apps/documents`/`apps/recurring` conventions).
- The specific tgju-style endpoint/library and its parsing — researcher to identify a current, least-fragile option (community libs like tgju-api exist but are reverse-engineered; treat as fragile).
- FX-rate decimal precision, the exact staleness threshold default, and refresh cadence (crontab) — sensible defaults, confirm in planning.
- UI layout for the Assets surface — deferred to `/gsd-ui-phase 8` (roadmap marks Phase 8 **UI hint: yes**). CONTEXT only fixes that the surface shows: per-holding quantity + value in default currency + gain/loss (currency) + stale badge; manual assets with current value + valuation history.
</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase scope & requirements
- `.planning/ROADMAP.md` §"Phase 8: Asset Foundation" — goal, 3 success criteria, dependencies (Phase 2, Phase 3), cross-cutting constraints; and §"Phase 9" to respect the Phase 8/9 boundary.
- `.planning/REQUIREMENTS.md` — ASSET-02, ASSET-05, ASSET-06 (this phase); ASSET-01/03/04 (Phase 9, do not build); NETW-01/02 (Phase 10 consumers of this foundation).
- `.planning/PROJECT.md` §"Key Decisions" + §"Assumptions"/"Constraints" — the asset/pricing/stale-degradation product decisions.

### Architecture & pitfalls (research — HIGH signal for this phase)
- `.planning/research/PITFALLS.md` — **Pitfall 2** (snapshot exchange rate at write-time, never live-FK-join — the single most load-bearing rule for D-03/D-11); **Pitfall 5** (asset-price scraping is fragile/ToS-uncertain — source adapter + per-source health + stale fallback); **Pitfall 6** (per-source idempotent Celery tasks, backoff/jitter, no monolith); **Pitfall 1** (Decimal, never float); **Pitfall 7** (tenant scoping incl. Celery tasks receiving object_ids + admin dropdowns).
- `.planning/research/ARCHITECTURE.md` and `.planning/research/SUMMARY.md` — asset catalog vs holdings split, stale mechanism rationale.
- `.planning/research/STACK.md` — Celery/Valkey background-job stack for the refresh task.

### Code to mirror (this repo)
- `backend/apps/core/models.py` (`OwnedModel`), `backend/apps/core/viewsets.py` (`OwnedModelViewSet`), `backend/apps/core/admin.py` (`OwnedModelAdmin`) — the multi-tenant base every owner-scoped asset model/endpoint reuses.
- `backend/apps/users/models.py` — `CURRENCY_CHOICES` (IRR/USD/EUR/XAU) and `UserSettings.default_currency` (the display pivot, D-12).
- `backend/apps/accounting/models.py` — `Account` DecimalField precision + currency pattern to mirror (D-13).
- `backend/apps/recurring/tasks.py` and `backend/apps/notifications/tasks.py` + `backend/config/settings/base.py` §`CELERY_BEAT_SCHEDULE` (crontab beat entries) — the existing periodic-Celery-task + beat-schedule pattern the price-refresh task follows (D-08).
- Frontend `formatMoney` Decimal-safe utility + the established i18n-namespace + TanStack-Query-hooks + shared-component patterns from Phases 3–7 (e.g. `frontend/src/lib/api/` hooks, `frontend/src/features/`) — reuse for the Assets UI.
</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `OwnedModel` / `OwnedModelViewSet` / `OwnedModelAdmin` (`apps/core`): the exact multi-tenant scaffold for the owner-scoped `Asset` + valuation-snapshot models and their API — same pattern proven through Phases 3–7.
- `CURRENCY_CHOICES` + `UserSettings.default_currency`: the currency vocabulary and the display-currency pivot already exist; no new currency picker needed.
- Existing Celery periodic-task pattern (`apps/recurring/tasks.py`, `apps/notifications/tasks.py`) + `CELERY_BEAT_SCHEDULE` in `config/settings/base.py`: the price-refresh task and its beat entry slot straight into this.
- Frontend: `formatMoney`, per-feature i18n namespaces (en+fa), TanStack Query hooks, shared MUI dialog/list patterns — the Assets page composes from these.

### Established Patterns
- **Snapshot-at-write-time** is already the codebase's discipline (accounts' `opening_balance` never re-derived; Phase-7 attachment metadata authoritative-at-write). The catalog + valuation snapshots extend it (D-03/D-11).
- **Shared/unscoped catalog + owner-scoped holdings** is the locked asset architecture (CLAUDE.md / PROJECT.md): prices are identical for all users → catalog is not owner-scoped; holdings/valuations are.
- **External fetch only in Celery**, request path never blocks on a third party (locked) — the API reads catalog rows, the beat task writes them.

### Integration Points
- New `assets` Django app registered in `INSTALLED_APPS`, routed under `backend/api/urls.py` (mirror how `documents`/`cheques` register).
- Price-refresh task added to `CELERY_BEAT_SCHEDULE`; runs in the already-healthy celery-worker/celery-beat containers.
- Net worth (Phase 10) and Phase 9 live sources both read from the catalog + `Asset` model produced here — keep both generic.
- No new notification wiring required for Phase 8 (stale surfaces in-UI, not via the notification system) — but the stale flag is available to Phase 9+ if a "prices went stale" reminder is ever wanted.
</code_context>

<specifics>
## Specific Ideas

- Iranian free-market FX rate (tgju.org / bonbast style) is the target — explicitly NOT the CBI official rate (D-05). This is a correctness requirement, not a preference.
- Currency holdings should show **gain/loss** vs an optional cost basis (why the `Asset` model carries `cost_basis`/`cost_currency`), so the user sees "my $5,000 is now worth X IRR, up/down Y."
- Stale badge copy is user-facing and bilingual — phrase it as "rate from N days/hours ago," localized with Persian digits in fa (reuse the Phase-2 Persian-digit utility).
</specifics>

<deferred>
## Deferred Ideas

- **Gold / crypto / TSE (بورس) live pricing** → Phase 9 (ASSET-01/03/04). The `Asset` model + catalog + adapter interface + stale mechanism are built generic in Phase 8 precisely so Phase 9 only adds source adapters + kinds.
- **Net-worth aggregation screen + historical net-worth trend** → Phase 10 (NETW-01/02). Phase 8 supplies the valued holdings + append-only valuation/price history; the aggregate view and trend chart are Phase 10.
- **Linking asset acquisition to account cash flow** (e.g. buying $5,000 debits an IRR account) — not in ASSET-02/05/06 scope; possible future refinement, note for the roadmap backlog if it recurs.
- **Configurable per-user staleness threshold / refresh cadence in Settings UI** — Phase 8 makes the threshold configurable in code/settings with a sensible default; a user-facing control is a later refinement if wanted.

*Discussion stayed within phase scope — the above are genuine future-phase items, already roadmapped where applicable.*
</deferred>

---

*Phase: 8-asset-foundation-manual-valuation-currency-holdings*
*Context gathered: 2026-07-17*
