# Phase 9: Live Market Pricing — Gold, Crypto & TSE - Context

**Gathered:** 2026-07-17
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 9 plugs the three highest-risk, scraping-heavy asset classes — **gold (ASSET-01)**, **crypto (ASSET-03)**, and **Iran stock market / بورس (ASSET-04)** — into the Phase-8 asset foundation. The foundation is generic and already built: the `Asset(kind, symbol, quantity, cost_basis)` model, the `PriceAdapter` interface (`fetch() -> list[RateResult]`), the per-`(slug, symbol)` `PriceSource`/append-only `FxRateSnapshot` catalog holding **symbol→IRR** rates, the per-source idempotent Celery refresh-task pattern + the `pricing` queue (now consumed), the staleness mechanism + reusable `StalePriceBadge`, and value resolution through IRR → `default_currency`.

**In scope (ASSET-01, ASSET-03, ASSET-04):**
- Three new `Asset` kinds (`gold`, `crypto`, `tse`) added to `ASSET_KIND_CHOICES` — **no schema change** (the model is already generic).
- One **source adapter per class** behind the existing `PriceAdapter` interface, each writing symbol→IRR snapshots under its own source `slug`, treated as a **fragile scraper** with per-source health + degrade-to-stale (Phase-8 pattern).
- **Independent per-source Celery refresh tasks** (never one monolith — Pitfall 6) with **per-class cadence**, each fetching only its own class so one source's failure only stales its own assets (success criterion 4 — structurally guaranteed by separate `PriceSource` rows + separate tasks).
- Value resolution generalized so gold/crypto/tse holdings value as `quantity × latest_rate(class_slug, symbol) → IRR → default_currency`, reusing the Phase-8 serializer machinery.
- The `AssetsPage` list + `AddAssetDialog` extended with the three new kinds (rows + type-adaptive add flow), reusing `StalePriceBadge` and the existing row/gain-loss treatment.

**Out of scope (belongs to later phases / deferred — do NOT build here):**
- **Net-worth aggregation + historical trend** → Phase 10 (NETW-01/02). Phase 9 only produces more valued holdings.
- **A per-source health surface** ("gold price source unavailable" app-level indicator) — the user chose the per-holding badge only for now (see Deferred).
- New asset *categories* beyond gold/crypto/tse; goals/prediction/gamification (later phases).
</domain>

<decisions>
## Implementation Decisions

### Gold — forms & units (Fork 1)
- **D-01:** The catalog carries a **curated set of the common Iranian gold instruments**, each its own symbol priced **directly in IRR**: 18k gram (طلای ۱۸ عیار), Emami coin (سکه امامی), Bahar Azadi (بهار آزادی), ½ coin (نیم‌سکه), ¼ coin (ربع‌سکه). The set is a curated constant (bilingual display name + unit per symbol), extendable later without a schema change — mirror how `CURRENCY_CHOICES` is a constant, not a table.
- **D-02:** When adding a gold holding the user **picks the instrument type**; `quantity` is in that instrument's **natural unit** — grams for gram-gold, count for coins. Each gold symbol carries display metadata: a bilingual name and its unit label (gram / coin) so the row reads "12.5 گرم طلای ۱۸ عیار" / "2 سکه امامی". `quantity` stays a `DecimalField` (fractional grams allowed; coins typically whole but not constrained).

### Crypto — price path & coins (Fork 2)
- **D-03:** Crypto is priced **directly in Toman/IRR from an Iranian exchange** (Nobitex-style) → one symbol→IRR catalog row per coin, **a single staleness axis** (no FX double-staleness), and prices that match what Iranian users actually transact at. Rejected: USD-global-source + FX-convert (introduces double-staleness and diverges from Iranian-exchange reality) — noted in Deferred.
- **D-04:** A **curated coin list** ships (BTC, ETH, USDT, + a few majors — final list confirmed at planning/research); USDT doubles as a de-facto dollar proxy. The model stays generic so more coins are a constant-list addition, not a schema change. User picks the coin when adding; `quantity` is coin amount (`DecimalField`, fractional).

### بورس / TSE — ticker identity & market hours (Fork 4 — not selected in discussion; resolved with defaults consistent with the cadence choice below)
- **D-05:** A TSE holding is identified by its **Persian ticker** (e.g. فولاد, خودرو) as the human-facing symbol; the adapter resolves/validates the ticker → TSETMC instrument id **at add-time** and stores both (display ticker + resolved id). Not a hardcoded curated watchlist (TSETMC has thousands of instruments) and not fully free-form (a resolve/validate step guards typos/unmatched symbols). Exact resolve mechanism is a research/impl detail.
- **D-06:** بورس staleness is **market-hours-aware**: "no fresh price outside trading hours" is **NORMAL, not a failure**. A بورس holding is only "stale" when a refresh **scheduled during open trading hours** failed — not merely because the market is closed (Sat–Wed ~9:00–12:30 Tehran; closed evenings/Thu/Fri). This adjusts the Phase-8 age-based staleness for the `tse` class specifically (do not show a stale badge all weekend when the last close is the legitimately-current price).

### Refresh cadence & per-source failure isolation (Fork 3)
- **D-07:** **Independent per-source Celery tasks** (one per class, never a monolith — Pitfall 6), each with **per-class cadence**: crypto **frequent** (~5–15 min, 24/7), gold **~hourly**, بورس **only during market hours** (~Sat–Wed 9:00–12:30 Tehran). Each task idempotently upserts under its own source slug and independently records its own health, so one source failing (403, markup change, downtime) **only stales its own assets** — the rest of the app is unaffected (success criterion 4).
- **D-08:** The **existing per-holding `StalePriceBadge`** is the staleness surface for this phase (reused verbatim, source-agnostic props). No new app-level per-source health surface ships now (deferred). Isolation is structural (separate `PriceSource` health rows + separate tasks + per-symbol staleness), not a new UI.

### Reused-from-Phase-8 (restated — locked, do not re-derive)
- **D-09:** Value resolution generalizes the Phase-8 pattern: gold/crypto/tse value = `quantity × latest_rate(class_slug, symbol)` (already IRR) → display-convert to `UserSettings.default_currency` via the FX catalog. The serializer's kind→slug branch (currently `currency`→FX_SLUG) is extended to map `gold`/`crypto`/`tse` to their class slugs; the stale/last-known-timestamp logic (`_value_source_symbols`) extends the same way. A stale price still yields the **last-known value, never blanked**.
- **D-10:** Optional `cost_basis` (defaulting to IRR) → gain/loss delta, exactly as currency holdings (neutral value figure, colored delta only when a cost basis exists).
- **D-11:** External fetches happen **ONLY in Celery** (locked); adapters are fragile scrapers behind the interface (fixed constant URLs / no SSRF, defensive `Decimal(str(x))` boundary parse + rate-sanity band, no logging of upstream bodies, backoff/jitter + capped retries, degrade-to-stale — never poison the catalog or crash the worker). Decimal everywhere.

### CRITICAL correctness landmine (flag for research + planner)
- **D-12:** **Toman vs Rial (×10).** The app stores money in **IRR (Rial)**, but Iranian sources (tgju, Nobitex, TSETMC) commonly quote in **Toman** (1 Toman = 10 Rial). Every adapter MUST normalize its source's Toman quotes to **Rial** before storing symbol→IRR, and this must be explicitly asserted in tests (a wrong ×10 silently makes every gold/crypto/بورس valuation off by an order of magnitude). Confirm each source's actual unit during research.

### Claude's Discretion
- Exact source endpoints/libraries per class (gold reference, Nobitex-style crypto, TSETMC) and their parse shapes — research picks the least-fragile current option; treat all as fragile/reverse-engineered (Pitfall 5). ToS/legality flagged LOW-confidence, not assumed.
- Final curated coin + gold-instrument lists, exact cadence numbers, the TSE market-hours schedule representation, and the ticker-resolve mechanism — sensible defaults, confirm at planning.
- Whether the three new kinds warrant a light UI-SPEC pass (`/gsd-ui-phase 9`) or just reuse the Phase-8 AssetsPage/AddAssetDialog contract — the surfaces already exist; only the new kind rows + add-dialog branches are net-new.
</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase scope & requirements
- `.planning/ROADMAP.md` §"Phase 9: Live Market Pricing" — goal, 4 success criteria (incl. #4 per-source failure isolation), depends-on Phase 8; and §"Phase 8" / §"Phase 10" for the boundaries.
- `.planning/REQUIREMENTS.md` — ASSET-01 (gold), ASSET-03 (crypto), ASSET-04 (بورس); NETW-01/02 are the Phase-10 consumers.
- `.planning/PROJECT.md` §"Key Decisions" / "Assumptions" — asset/pricing/stale-degradation product decisions; the "live asset pricing depends on fragile Iranian sources → graceful degradation" constraint.

### The Phase-8 foundation this phase extends (the contract to honor)
- `.planning/phases/08-asset-foundation-manual-valuation-currency-holdings/08-CONTEXT.md` — D-01..D-13 (generic Asset, shared-catalog/owner-holdings, staleness, IRR pivot).
- `.planning/phases/08-asset-foundation-manual-valuation-currency-holdings/08-RESEARCH.md` — the source-adapter interface, per-source Celery task design, catalog shape, staleness computation; the scraping-fragility findings.
- `.planning/phases/08-asset-foundation-manual-valuation-currency-holdings/08-PATTERNS.md` — file:line analogs for every asset file.
- `.planning/phases/08-asset-foundation-manual-valuation-currency-holdings/08-UI-SPEC.md` — the AssetsPage / StalePriceBadge / add-dialog design contract the new kinds must match.

### Architecture & pitfalls (research — HIGH signal)
- `.planning/research/PITFALLS.md` — **Pitfall 5** (asset-price scraping is fragile/ToS-uncertain; TSETMC 403-prone; source-adapter + per-source health + stale fallback — non-negotiable); **Pitfall 6** (per-source idempotent Celery tasks, backoff/jitter, one task per source, no monolith); **Pitfall 1** (Decimal, never float — plus the Toman/Rial ×10 landmine, D-12); **Pitfall 7** (tenant scoping — but note the catalog is unscoped by design; owned holdings stay scoped).
- `.planning/research/STACK.md` — Celery/Valkey background-job stack for the refresh tasks.

### Code to extend (this repo — the exact seams)
- `backend/apps/assets/models.py` — `ASSET_KIND_CHOICES` (add gold/crypto/tse; the comment already anticipates it), the generic `Asset` + per-`(slug,symbol)` `PriceSource`/`FxRateSnapshot`.
- `backend/apps/assets/adapters.py` — the `PriceAdapter` base + `fetch() -> list[RateResult]` + the `FreeMarketFxAdapter`/`fx_adapter()` precedent to mirror for gold/crypto/tse adapters.
- `backend/apps/assets/catalog.py` — `upsert_rate` / `latest_rate` / `catalog_is_stale` / `record_failed_attempt` / `STALE_THRESHOLD` (the market-hours-aware staleness for `tse` extends this).
- `backend/apps/assets/tasks.py` + `backend/config/settings/base.py` §`CELERY_BEAT_SCHEDULE` + `docker-compose.yml` (`pricing` queue already consumed) — the per-source task + beat pattern to add three class tasks to.
- `backend/apps/assets/serializers.py` — the kind→slug value-resolution + `_value_source_symbols` staleness logic to generalize (D-09).
- `frontend/src/features/assets/AssetsPage.tsx` + `AddAssetDialog.tsx` + `StalePriceBadge.tsx` + `frontend/src/lib/api/useAssets.ts` + the `assets` i18n namespace — extend for the three new kinds.
</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- The **entire Phase-8 pricing pipeline** is designed for this: `PriceAdapter` interface, per-`(slug,symbol)` catalog, `upsert_rate`/`latest_rate`/`catalog_is_stale`, per-source Celery tasks, the `pricing` queue, `StalePriceBadge`, and IRR→default_currency value resolution. Phase 9 adds adapters + kinds + tasks, not new infrastructure.
- `ASSET_KIND_CHOICES` and the `Asset.symbol` field already carry a comment noting Phase 9 adds gold/crypto/tse with no schema change.
- `StalePriceBadge` props are source-agnostic (`lastSuccessfulFetchAt`, `isStale`) → reused verbatim for the new kinds.
- Frontend: `useAssets` hooks, `formatMoney`, the `assets` i18n namespace, AssetsPage rows + AddAssetDialog kind-toggle — all extend to new kinds.

### Established Patterns
- **One task per source** (Pitfall 6) — each class gets its own beat-scheduled task; a failure in one never blocks another. This is exactly what success criterion 4 needs — isolation is structural.
- **Shared unscoped catalog + owner-scoped holdings** — gold/crypto/tse prices are identical for all users (catalog, unscoped); holdings are owner-scoped.
- **Snapshot-at-write + degrade-to-stale** — each adapter's fetch upserts an append-only snapshot; failure records a failed attempt and the last-known price still values the holding.

### Integration Points
- New source `slug`s (e.g. `gold`, `crypto`, `tse`) join the existing `FX_SLUG` in the catalog; the serializer maps each `Asset.kind` to its slug.
- New beat entries in `CELERY_BEAT_SCHEDULE` (STABLE names) with per-class cadence; tasks run on the already-consumed `pricing` queue — no compose change needed this time.
- New kind branches in `AddAssetDialog` (pick gold instrument / coin / resolved ticker + quantity + optional cost basis) and new row rendering in `AssetsPage`.
- Phase 10 (net worth) reads all these valued holdings from the same `Asset` model — keep everything consistent with the Phase-8 value contract.
</code_context>

<specifics>
## Specific Ideas

- **Iranian market reality drives every choice:** gold tracked as the actual traded instruments (18k gram + the coin ladder), crypto priced in Toman on an Iranian exchange (what users pay), بورس by Persian ticker with trading-hours-aware staleness. Do NOT price these off global/USD references that diverge from what the user sees locally.
- **USDT as a dollar proxy** falls out of the Toman-crypto path for free.
- The **Toman/Rial ×10 normalization (D-12)** is the single most likely silent bug — every adapter test must pin the stored Rial value against a known Toman quote.
- بورس "stale" outside trading hours is a **product decision, not a bug** — the badge must respect market hours (D-06).
</specifics>

<deferred>
## Deferred Ideas

- **App-level per-source health surface** ("gold price source unavailable" banner/indicator) — considered and declined for Phase 9; the per-holding `StalePriceBadge` + structural isolation cover success criterion 4. Revisit if the user wants at-a-glance source status.
- **USD-global crypto pricing path** (Coingecko/Binance + FX convert) — rejected in favor of Toman-direct (single staleness axis, Iranian-exchange reality). Could be added later for coins an Iranian exchange doesn't list.
- **Additional gold instruments / coins / more crypto** beyond the curated sets — trivial constant-list additions later; not a schema change.
- **Net-worth aggregation + historical trend across all assets** → Phase 10 (NETW-01/02).
- **بورس intraday/last-trade vs closing-price granularity nuances**, dividend/adjustment handling — keep Phase 9 to a single current reference price per instrument; finer market-data modeling is out of scope.

*Discussion stayed within phase scope — the above are genuine future/other-phase items.*
</deferred>

---

*Phase: 9-live-market-pricing-gold-crypto-tse*
*Context gathered: 2026-07-17*
