# Phase 10: Net Worth, Valuation & Data Export - Context

**Gathered:** 2026-07-18
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 10 is the product's core payoff: a single, trustworthy **net-worth** figure in the user's default currency (NETW-01), a **historical net-worth trend** (NETW-02), and **CSV data export** (EXPORT-01). It aggregates everything the prior phases built — account balances (Phase 3/4), assets (Phase 8/9), and pending cheques + outstanding installments (Phase 6) — into one number, a trend, and an export.

**In scope (NETW-01, NETW-02, EXPORT-01):**
- A net-worth computation summing accounts + assets and subtracting cheque/installment liabilities, all converted to `default_currency`.
- A historical trend built by **reconstructing** each date's net worth from append-only event history (not a write-time snapshot table).
- **Minimal new forward event-logging** so reconstruction is exact from this phase onward (cheque transition dates + asset quantity-change log).
- A net-worth screen: headline total + trend chart + composition breakdown + an aggregate stale indicator.
- A CSV export (zipped per-entity, Excel-Persian-safe).

**Out of scope (later phases / deferred):**
- Savings goals + spend prediction → Phase 11; gamification → Phase 12.
- Async/queued export for very large datasets (deferred — single-user, modest data now).
- Exact reconstruction of net worth for dates BEFORE this phase ships (the missing event history can't be recovered — documented approximation, see D-05).
</domain>

<decisions>
## Implementation Decisions

### Net-worth scope — what's summed (Fork 1)
- **D-01:** Net worth = **accounts + assets + pending RECEIVED cheques − pending ISSUED cheques − outstanding installment/loan balances** — the full assets−liabilities picture (the truest "what am I actually worth"). Cheques and installment debt count **only while pending/outstanding**; once a cheque is cashed or an installment paid, it has already moved an account balance, so counting it again would double-count. Everything is converted to `default_currency`.

### History mechanism — reconstruct, not snapshot (Fork 2)
- **D-02:** Net worth is a **derived, on-demand computation over the append-only event history** — there is NO write-time `NetWorthSnapshot` table as the source of truth. The current total and every historical trend point are computed the **same way**: net worth as a pure function of the logs, evaluated at a given date.
- **D-03:** The NETW-02 trend reconstructs each date by replaying the logs with the **rates/valuations AS OF that date** (snapshot-at-write-time discipline — PITFALLS.md Pitfall 2). A past trend point never silently changes because it reads that date's historical rate, never today's rate.
- **D-07:** Performance — the trend series MAY be **cached/materialized** for speed (e.g. store computed daily points), but the **source of truth is the on-demand reconstruction**, not a write-time snapshot. Research/planner choose the caching strategy (a materialized cache is fine as long as it's derived-and-rebuildable, not authoritative).

### Reconstruction gaps — add minimal forward event-logging (Fork 2 follow-up)
- **D-04:** Reconstruction is **exact from existing dated logs** for: account balances (← transactions), asset **prices** (← the append-only `FxRateSnapshot`/price catalog, Phase 8/9), and manual-asset valuations (← the append-only `ValuationSnapshot`, Phase 8). Two components lack event history today and this phase **adds minimal append-only forward event-logging** so they become exact from now on:
  1. **Cheque status-transition dates** — record when a cheque was cashed/bounced/cancelled (`cashed_on`/`bounced_on`/`cancelled_on` or an equivalent transition log) so the "which cheques were pending on date D" set is reconstructable. (The Cheque FSM currently stores only the current `status`, no transition timestamp — django-fsm with no fsm-log.)
  2. **Asset quantity-change log** — an append-only record of holding-quantity changes, since `Asset.quantity` is a single mutable field today.
- **D-05:** **Accuracy boundary.** Reconstruction is **exact from this phase's ship date forward**. For price-dependent components it is additionally bounded by FX/price history (Phase 8/9 onward). Dates **before** this phase use the best-available approximation — current quantity assumed held throughout; cheque `due_date`/current-status as the pending proxy — and existing already-cashed/bounced cheques have no recoverable transition date. The trend must **surface an "exact from {date}" boundary** and visually distinguish the approximate region rather than presenting it as authoritative.

### Currency conversion
- **D-06:** Every component converts to the user's `default_currency`. For the **current** total, use the latest catalog rate; for a **historical** point, use the rate **as of that date** from the `FxRateSnapshot` history (never today's rate for a past point). Reuse the assets serializer's `FX_SLUG` / `KIND_SLUG` pivot (`quantity × symbol→IRR rate → IRR → default_currency`). Account balances in a non-default currency convert the same way.

### CSV export shape (Fork 3)
- **D-08:** Export is a **ZIP of per-entity CSV files** — `accounts.csv`, `transactions.csv`, `cheques.csv`, `assets.csv`. **UTF-8 with a BOM** (so Persian renders correctly when opened in Excel). Every dated row carries **both a Gregorian and a Jalali date column**. Headers are **localized to the current UI locale**. Money is exported as **raw decimal strings** (unformatted — analysis / re-import friendly, no thousands separators or currency symbols). **Synchronous download** (single-user, modest data); async/queued generation is deferred.

### Net-worth screen presentation (Fork 4)
- **D-09:** The net-worth screen shows: the **headline total** (in `default_currency`) + the **trend chart** (NETW-02) + a **composition breakdown** (accounts, currency, gold, crypto, بورس, manual assets, minus cheque/installment liabilities) so the assets−liabilities figure is legible + an **aggregate stale indicator** when any component's price rate is stale (reuse the Phase-9 stale concept). The total is **never blanked** — a stale component contributes its last-known value, consistent with the non-negotiable stale-indicator constraint.

### Claude's Discretion
- Whether net worth + trend live behind a new endpoint on a new `apps/reporting` (or similar) app vs extending an existing one; the exact response shape; the reconstruction algorithm (cumulative sums + a single walk over rate history for efficiency) and the caching/materialization choice (D-07).
- The frontend charting approach for the trend (check whether Phase-4 reporting already introduced a chart lib before adding one).
- Exact new-event-log model shapes for D-04 (dedicated fields on Cheque vs a transition-log table; a quantity-change log table vs event rows) — research/planner decide the minimal correct design.
- The "exact from {date}" boundary computation + how the approximate trend region is visually annotated.
- Export column sets per entity, and whether to include attachments metadata (probably not — bytes live in SeaweedFS).
</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase scope & requirements
- `.planning/ROADMAP.md` §"Phase 10: Net Worth, Valuation & Data Export" — goal, 3 success criteria, depends-on Phase 4/6/9; §"Phase 11" for the boundary.
- `.planning/REQUIREMENTS.md` — NETW-01, NETW-02, EXPORT-01.
- `.planning/PROJECT.md` §"Key Decisions" — the snapshot-at-write-time rule and the "single trustworthy net-worth picture" core value.

### Architecture & pitfalls (research — THE central rule for this phase)
- `.planning/research/PITFALLS.md` — **Pitfall 2 (snapshot exchange rate at write-time / reconstruct a past date entirely from that date's snapshotted rates — this is the load-bearing rule the whole reconstruct approach depends on)**; Pitfall 1 (Decimal, never float — every summed figure); Pitfall 7 (tenant scoping — the net-worth computation and export MUST be owner-scoped end-to-end).
- `.planning/research/ARCHITECTURE.md`, `.planning/research/STACK.md`.

### Code to aggregate/extend (this repo)
- `backend/apps/accounting/viewsets.py` + `serializers.py` — the `current_balance = opening_balance + Sum(transactions.amount)` DB-annotation pattern (account balances) + the Phase-4 reporting/aggregation queryset shaping to mirror.
- `backend/apps/assets/serializers.py` — `FX_SLUG` / `KIND_SLUG` value resolution + IRR→`default_currency` pivot + `is_stale` attribution (reuse for the net-worth conversion + aggregate stale flag); `backend/apps/assets/models.py` `FxRateSnapshot` ("Any past date's rate is reconstructable from this log") — the as-of-date rate source.
- `backend/apps/cheques/models.py` — the `Cheque` FSM (`direction` issued/received, `status` pending/cashed/bounced/cancelled, `amount`, `currency`, `due_date`) — the liability/receivable source; **this is where D-04's transition-date logging is added**.
- `backend/apps/recurring/models.py` — `RecurringItem` (installment templates: `amount`, `start_date`, `next_due_date`, `installment_count`, `end_date`, `type` bill/installment, `status`) — the outstanding-installment source; research must determine outstanding-balance-at-date reconstructability (materialized instances + paid dates from Phase 6).
- Phase-2 Jalali backend utility (`jdatetime`-based; see `backend/apps/accounting/filters.py`) — for the export's Jalali date column.
- `backend/apps/users/models.py` `UserSettings.default_currency` — the conversion pivot; `apps/core` OwnedModel/scoping for the new owner-scoped endpoints.
- Frontend: `formatMoney`, per-feature i18n namespaces (en+fa), TanStack Query hooks, the AppBar/Router nav pattern (a new Net Worth page + nav item) — and whatever chart dependency (if any) Phase 4 reporting used.
</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- **Account balance** already computes as `opening_balance + Sum(transactions.amount)` via DB annotation (Phase 4) — the accounts leg of net worth reuses it; a past-date balance = opening + Sum(transactions with date ≤ D).
- **Asset value resolution** (assets serializer: `KIND_SLUG` → `latest_rate(slug, symbol)` → IRR → `default_currency`, plus `is_stale`) is directly reusable — for a historical point, swap `latest_rate` for an as-of-date lookup against `FxRateSnapshot`.
- **`FxRateSnapshot`** is append-only and explicitly "any past date's rate is reconstructable" — the backbone of historical conversion.
- **`ValuationSnapshot`** (manual assets, Phase 8) is append-only + dated — manual-asset history reconstructs exactly.
- **Cheque** carries `direction` + FSM `status` + `due_date` + `amount`/`currency` — the receivable/payable legs; **needs transition-date logging added** (D-04).
- Frontend `formatMoney`, i18n namespaces, query hooks, nav pattern — the net-worth screen + export button compose from these.

### Established Patterns
- **Snapshot-at-write-time / reconstruct-from-historical-rates** is the codebase's discipline (opening_balance immutable; FxRateSnapshot/ValuationSnapshot append-only) — reconstruction is the natural extension, not a new paradigm.
- **Shared unscoped price catalog + owner-scoped everything-else** — the net-worth computation is strictly owner-scoped; only the rate catalog is shared.
- **DB-side aggregation** (values().annotate(Sum)) is the house pattern for totals — prefer it over Python loops for the current total.

### Integration Points
- A new owner-scoped net-worth endpoint (current total + breakdown) and a trend endpoint (reconstructed series over a date range), likely a new `apps/reporting`-style app (or extend accounting), routed under `backend/api/urls.py`.
- The CSV export endpoint streams a ZIP; reuses each app's data + the Jalali util.
- D-04's new event logs (cheque transition dates, asset quantity-change log) are additive migrations touching `apps/cheques` and `apps/assets`.
- A new frontend Net Worth page + nav item (mirror the Assets page wiring); the export is a button that downloads the ZIP.
</code_context>

<specifics>
## Specific Ideas

- The user explicitly wants the **truest** net-worth number (assets − liabilities, incl. pending cheques and installment debt), and chose the **harder reconstruct-from-history** path over easy forward snapshots — accuracy matters here more than implementation ease.
- Because reconstruction can't be exact for pre-phase dates, the trend must be **honest about its accuracy boundary** ("exact from {date}") rather than pretending older points are authoritative.
- Export targets a **bilingual Iranian user opening Excel** — UTF-8 BOM + both Jalali & Gregorian date columns + localized headers are correctness requirements, not polish.
- Reuse the **Phase-9 stale concept** at the aggregate level so a partly-stale net worth is visibly flagged, never silently wrong.
</specifics>

<deferred>
## Deferred Ideas

- **Async/queued CSV export** (Celery-generated + download link/notification) — deferred; synchronous is fine for a single-user modest dataset. Revisit if data volume grows.
- **Exact reconstruction of pre-phase-10 history** (cheque transition timing, asset quantity changes before the event log existed) — inherently unrecoverable; handled as a documented approximation with an "exact from" boundary, not solved this phase.
- **Savings goals + spend prediction** → Phase 11 (net worth + balances feed goal progress there).
- **Gamification** → Phase 12.
- A **write-time NetWorthSnapshot as source of truth** — explicitly rejected in favor of on-demand reconstruction (D-02); a materialized cache is allowed but only as a rebuildable derivative.

*Discussion stayed within phase scope — the above are genuine future/other-phase items.*
</deferred>

---

*Phase: 10-net-worth-valuation-data-export*
*Context gathered: 2026-07-18*
