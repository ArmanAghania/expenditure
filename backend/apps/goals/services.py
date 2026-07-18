"""Goal progress aggregator (GOAL-03) — the numerator half of D-01/D-02.

`goal_progress(goal, user, default_currency)` composes ONLY the goal's LINKED
account balances + linked asset values, each converted to `default_currency`,
into a wire-ready progress dict. It deliberately does NOT call the reporting
net-worth aggregator and slice it: that aggregator sums EVERY owned
account/asset, whereas a goal's numerator is exactly its linked subset (RESEARCH
Anti-Patterns / Pattern 1). Composing per-leg is the only correct path.

Invariants (mirrored from net_worth, the leg-structure analog):
- OWNER SCOPING IS EXPLICIT: the account transaction leg reads
  `Transaction.objects.for_user(user)` — the caller is a serializer method, not
  an OwnedModelViewSet, so scoping is never automatic (Pitfall 7 / T-11-tenant).
- ONE valuation code path: asset values + IRR pivot + staleness reuse
  `apps/assets/valuation` verbatim — never a second copy that could drift.
- Decimal-only; money leaves as plain strings via `money_str` (Pitfall 1).
- Multi-currency: EACH currency leg is converted to IRR (then pivoted to
  `default_currency`) before summing — raw per-currency sums are NEVER blended
  (Pitfall 3 / T-11-precision).
- The total is NEVER blanked: a stale/missing-rate leg contributes its last-known
  value (or Decimal("0") when the rate is entirely missing) and only flips the
  aggregate `is_stale` flag (D-02 / Pitfall 4 / T-11-degrade).
- The per-currency account Sum ends with an explicit `.order_by()` so
  `Meta.ordering` cannot leak into GROUP BY and corrupt the sums (Pitfall 1).
- Progress is pace-free (no on-track/projection — that is v2 REFINE-03, D-01).
"""
from decimal import Decimal

from django.db.models import Sum

from apps.accounting.models import Transaction
from apps.assets import catalog
from apps.assets.models import PriceSource
from apps.assets.valuation import (
    FX_SLUG,
    currency_to_irr,
    money_str,
    pivot_irr_to,
    value_irr,
    value_source_triples,
)


def _oldest_fetch(triples):
    """OLDEST `last_successful_fetch_at` across the catalog sources every priced
    leg depends on (the aggregate freshness stamp, mirrors
    apps/reporting/services.py:_oldest_fetch). None when no source has ever
    fetched. ISO string on the wire."""
    stamps = []
    for slug, symbol, _ignore_age in triples:
        source = PriceSource.objects.filter(slug=slug, symbol=symbol).first()
        if source is not None and source.last_successful_fetch_at is not None:
            stamps.append(source.last_successful_fetch_at)
    return min(stamps).isoformat() if stamps else None


def goal_progress(goal, user, default_currency):
    """Auto-derived progress for `goal`, pivoted to `default_currency` (GOAL-03).

    Returns a wire-ready dict:
        {current, target, progress_pct (plain str), is_stale (bool),
         last_successful_fetch_at (ISO|None)}

    `current` = Σ over the goal's LINKED accounts (opening_balance + Σ txn.amount,
    per currency → IRR) + Σ over the goal's LINKED assets (`value_irr`, last-known
    even when stale), the summed IRR total then pivoted to `default_currency`. A
    missing-rate leg degrades to a Decimal("0") contribution but the total is
    still shown and `is_stale` flips true. `progress_pct` is the raw ratio
    `current / target × 100` (may exceed 100 for an over-funded goal — reported
    honestly, never clamped in the data)."""
    total_irr = Decimal("0")
    # (slug, symbol, ignore_age) triples whose catalog health drives is_stale.
    stale_triples = set()

    # 1) ACCOUNTS leg — per-currency (opening_balance + Σ txn.amount) across ONLY
    #    the goal's LINKED accounts (goal.accounts is prefetched by GoalViewSet).
    #    Signed storage means one Sum; the explicit .order_by() AFTER
    #    .values().annotate() is load-bearing (Pitfall 1). One query for ALL
    #    linked accounts' deltas — never a per-account aggregate (bounded, T-11-perf).
    linked_accounts = list(goal.accounts.all())
    balances = {}
    for acct in linked_accounts:
        balances[acct.currency] = (
            balances.get(acct.currency, Decimal("0")) + acct.opening_balance
        )
    if linked_accounts:
        account_ids = [a.id for a in linked_accounts]
        delta_rows = (
            Transaction.objects.for_user(user)
            .filter(account_id__in=account_ids)
            .values("account__currency")
            .annotate(s=Sum("amount"))
            .order_by("account__currency")
        )
        for row in delta_rows:
            ccy = row["account__currency"]
            balances[ccy] = balances.get(ccy, Decimal("0")) + (
                row["s"] or Decimal("0")
            )
    for ccy, bal in balances.items():
        # Convert EACH currency leg to IRR before summing (Pitfall 3 — never blend
        # raw per-currency sums). A missing rate → 0 contribution, still flags stale.
        total_irr += currency_to_irr(bal, ccy, None) or Decimal("0")
        if ccy and ccy != "IRR":
            stale_triples.add((FX_SLUG, ccy, False))

    # 2) ASSETS leg — reuse the valuation module (one code path). value_irr returns
    #    the LAST-KNOWN value even when stale, so a stale asset still counts toward
    #    the numerator (never blanked); a missing rate degrades to 0 (Pitfall 4).
    for asset in goal.assets.all():
        total_irr += value_irr(asset, as_of=None) or Decimal("0")
        stale_triples |= value_source_triples(asset, default_currency)

    # The default_currency display pivot is itself a (possibly stale) FX axis.
    if default_currency != "IRR":
        stale_triples.add((FX_SLUG, default_currency, False))

    # PIVOT the summed IRR total → default_currency (identity for IRR). None when
    # the default_currency FX rate is unavailable — the numerator degrades to 0 for
    # the ratio while `current` surfaces as null (never a crash).
    current = pivot_irr_to(total_irr, default_currency, None)

    # STALENESS is a CURRENT-health concept: a stale source already returned its
    # last-known value above, so the total is never blanked — is_stale only
    # annotates (D-02 / Pitfall 4).
    is_stale = any(
        catalog.catalog_is_stale(slug=slug, symbol=symbol, ignore_age=ignore_age)
        for (slug, symbol, ignore_age) in stale_triples
    )

    # Raw ratio (honest — may exceed 100 for an over-funded goal). target is
    # validated > 0 at write (GoalSerializer.validate_target); guard anyway.
    current_val = current if current is not None else Decimal("0")
    if goal.target and goal.target > 0:
        progress_pct = (current_val / goal.target) * Decimal("100")
    else:
        progress_pct = Decimal("0")

    return {
        "current": money_str(current),
        "target": money_str(goal.target),
        "progress_pct": money_str(progress_pct),
        "is_stale": is_stale,
        "last_successful_fetch_at": _oldest_fetch(stale_triples),
    }
