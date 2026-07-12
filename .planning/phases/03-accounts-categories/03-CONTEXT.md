# Phase 3: Accounts & Categories - Context

**Gathered:** 2026-07-12
**Status:** Ready for planning

<domain>
## Phase Boundary

Users can set up the accounts (with currency) and the category structure that every later feature (transactions, cheques, assets) attaches to. This is a foundational data-modeling phase: no transaction recording exists yet (that's Phase 4) — this phase establishes the `Account` and `Category` models, their CRUD API, and the corresponding UI screens.

</domain>

<decisions>
## Implementation Decisions

### Balance Model
- **D-01:** `Account` stores an `opening_balance` field set at creation, not a directly user-editable "current balance" field. "Current balance" for this phase equals `opening_balance` (no transactions exist yet to adjust it). Phase 4 will redefine "current balance" as `opening_balance + sum(transactions)` — the field's meaning and storage never change, only what's computed on top of it, avoiding a data migration or semantic break later.

### Account Currency Scope
- **D-02:** Accounts use the same curated 4-option currency list already established in Phase 2's `UserSettings.default_currency` (`CURRENCY_CHOICES`: IRR, USD, EUR, XAU/gold) — reused for consistency across the app rather than introducing a second currency enum. Note: the user explicitly chose to keep gold (XAU) as a selectable account currency even though it's unusual for a spendable bank/cash account (more naturally an asset type) — this is a deliberate choice, not an oversight, so don't "fix" it during implementation.

### Category Structure
- **D-03:** Categories are split into two separate lists: expense categories and income categories (not one shared flat pool). This matches wanting to report spend-by-category and income-by-source as distinct views. Categories are flat (no sub-category hierarchy) for v1, per REQUIREMENTS.md's REFINE-01 deferring hierarchy to v2.

### Archiving Semantics
- **D-04:** Archiving an account hides it from pickers used for new transactions/entries going forward, but all historical data referencing it (once Phase 4+ exists) remains fully intact and reportable. Archiving is reversible — an archived account can be un-archived at any time. This is a soft state flag (`is_archived`), not a deletion.

### Claude's Discretion
- Exact `Account` model field names beyond what's specified (e.g. `name`, `account_type`/label if any beyond a free-text name — user did not request distinct account "types" like bank/cash/credit with behavioral differences, so keep it simple: a plain name field, no type-driven logic, unless a genuine structural need surfaces during planning).
- Whether `Category` needs a `type` field (`expense`/`income`) on one model, or two separate models/tables for expense vs. income categories — an implementation detail as long as the two lists are genuinely kept separate per D-03.
- Ordering/display conventions for accounts and categories in list UIs.
- Whether category color/icon fields are worth adding now (not requested — default to no, keep it minimal, categories are just named groupings for v1).

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Project Context & Scope
- `.planning/PROJECT.md` — core value, requirement set, key decisions (Decimal money convention, multi-tenancy)
- `.planning/REQUIREMENTS.md` — this phase covers ACCT-01, ACCT-02, ACCT-03, TXN-04
- `.planning/ROADMAP.md` — Phase 3 goal, success criteria, dependency position (depends on Phase 1 + Phase 2)

### Research (architecture/pitfalls still apply)
- `.planning/research/ARCHITECTURE.md` — transfers modeled as a paired-transaction pattern (relevant context for Phase 4, but Account's shape should anticipate this — e.g. no assumption that all money movement is unidirectional); `OwnedModel`-based multi-tenancy is the mandatory base for `Account`/`Category`
- `.planning/research/PITFALLS.md` — money fields must be `DecimalField`, never float or int-cents-as-float; this applies to `opening_balance` from day one
- `.planning/research/FEATURES.md` — table-stakes account/category modeling patterns from mainstream tools (Firefly III, YNAB, Actual) informed this phase's original scoping

### Existing Code (Phase 1/2 foundation this phase builds on)
- `backend/apps/core/models.py` — `OwnedModel`/`OwnedQuerySet`/`OwnedManager` — `Account` and `Category` MUST inherit `OwnedModel`, exposed only via a subclass of `OwnedModelViewSet` (`apps/core/viewsets.py`), per this file's own docstring mandate for every future owned model.
- `backend/apps/users/models.py` — `CURRENCY_CHOICES` (IRR/USD/EUR/XAU) already defined here for `UserSettings.default_currency`; per D-02, `Account.currency` should reuse this same choices list (import/reference it, don't duplicate the tuple).
- `frontend/src/features/settings/SettingsPage.tsx` — existing authenticated-screen pattern (react-hook-form + MUI `Select`/`TextField`, dirty-gated save, Snackbar feedback) to follow for the new Accounts/Categories screens.
- `backend/apps/users/tests/test_settings.py`, `backend/apps/core/tests/test_isolation.py` — existing test structure/fixture conventions (`alice`/`bob`, `api_client`) to extend for `Account`/`Category` tests.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `OwnedModel`/`OwnedQuerySet`/`OwnedManager`/`OwnedModelViewSet`/`IsOwner` (Phase 1) — the mandatory multi-tenancy base for `Account` and `Category`.
- `CURRENCY_CHOICES` (Phase 2, `apps/users/models.py`) — reuse directly for `Account.currency` per D-02.
- MUI theme/RTL/i18n foundation (Phase 2) — new screens must support both locales and RTL from the start, consistent with the rest of the app.
- `useUserSettings`-style TanStack Query hook pattern (Phase 2, `frontend/src/lib/api/useUserSettings.ts`) — follow the same pattern for new `useAccounts`/`useCategories` hooks.

### Established Patterns
- Every owned model inherits `OwnedModel`; every viewset inherits `OwnedModelViewSet`; every admin registration inherits `OwnedModelAdmin` (Phase 1's `apps/core/admin.py`) if `Account`/`Category` are registered in the custom admin site.
- Money fields are always `DecimalField`, never float.

### Integration Points
- `Account.currency` reuses Phase 2's `CURRENCY_CHOICES`.
- Category split (expense vs. income) needs to be modeled in a way Phase 4's transaction form can cleanly pick "expense categories" or "income categories" depending on transaction type.

</code_context>

<specifics>
## Specific Ideas

- Explicit user choice to keep gold (XAU) as a selectable account currency despite it being unusual for a spendable account — not to be "corrected" during planning/implementation.
- Opening-balance-not-editable-balance pattern chosen specifically to avoid a later data-model rewrite when Phase 4 introduces real transactions.

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within Phase 3 scope. (Sub-category hierarchy remains explicitly deferred to v2 per REQUIREMENTS.md's REFINE-01, not re-discussed here.)

</deferred>

---

*Phase: 03-accounts-categories*
*Context gathered: 2026-07-12*
