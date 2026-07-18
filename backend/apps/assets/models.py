from django.db import models

from apps.core.models import OwnedModel
from apps.users.models import CURRENCY_CHOICES

# Phase 8 asset kinds (D-02). Phase 9 adds gold/crypto/tse against this same
# generic model — a constant-list addition (like CURRENCY_CHOICES), no shape
# change to the generic holding (D-01/D-03/D-05).
ASSET_KIND_CHOICES = [
    ("currency", "Currency"),
    ("manual", "Manual"),
    ("gold", "Gold"),
    ("crypto", "Crypto"),
    ("tse", "Stocks (TSE)"),
]

MANUAL_SUBTYPE_CHOICES = [
    ("real_estate", "Real estate"),
    ("vehicle", "Vehicle"),
    ("other", "Other"),
]


# ---------------------------------------------------------------------------
# UNSCOPED shared price catalog (NOT OwnedModel).
#
# Prices are identical for every user, so the catalog is the deliberate
# unscoped exception carved out in OwnedModel's docstring ("the shared Asset
# price catalog, which is unscoped by design"). CLAUDE.md shared-catalog rule.
# ---------------------------------------------------------------------------


class PriceSource(models.Model):
    """Registry + per-(source, symbol) health row (D-06/D-09/D-10).

    One row per (slug, symbol) so staleness and the last-known price are read
    cheaply without scanning the append-only history. A failed fetch degrades
    this row to stale WITHOUT blanking `last_price`/`last_successful_fetch_at`
    (ASSET-06 — last-known value is never lost)."""

    slug = models.CharField(max_length=50)  # e.g. "freemarket_fx" / "gold" / "crypto" / "tse"
    # Width 32 (not 12): the TSETMC insCode is a 17-digit string (Phase 9 /
    # RESEARCH Pitfall 2) — 12 would truncate/DataError. "USD"/"EUR"/"BTC" fit too.
    symbol = models.CharField(max_length=32)
    quote_currency = models.CharField(max_length=10, default="IRR")  # pivot currency
    # Rate/price precision 30/8 (not 20/3): USD/EUR→IRR are large integers and
    # Phase-9 crypto/gold fractions need 8 places. Decimal-only (D-13/Pitfall 1).
    last_price = models.DecimalField(max_digits=30, decimal_places=8, null=True, blank=True)
    last_successful_fetch_at = models.DateTimeField(null=True, blank=True)  # drives is_stale (D-09)
    last_attempt_at = models.DateTimeField(null=True, blank=True)
    last_attempt_ok = models.BooleanField(default=False)  # D-09: failed attempt => stale
    is_active = models.BooleanField(default=True)
    # Resolved human-facing label homed on the health row (RESEARCH Open Q2):
    # the tse company name / gold instrument name the serializer reads (09-04).
    display_name = models.CharField(max_length=200, blank=True, default="")

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["slug", "symbol"], name="uniq_source_symbol")
        ]

    def __str__(self):
        return f"{self.slug}:{self.symbol}"


class FxRateSnapshot(models.Model):
    """APPEND-ONLY price history (D-03/D-11) — never updated in place.

    Any past date's rate is reconstructable from this log. Idempotent per
    (source, symbol, fetched_at) so a retried task never double-writes
    (Pitfall 6). An admin manual override is just another snapshot here with
    `is_manual=True` (D-07) — the catalog treats it identically to a fetched one."""

    source = models.ForeignKey(PriceSource, on_delete=models.CASCADE, related_name="snapshots")
    symbol = models.CharField(max_length=32)  # widened for the 17-digit TSE insCode (Pitfall 2)
    rate = models.DecimalField(max_digits=30, decimal_places=8)  # symbol -> IRR
    fetched_at = models.DateTimeField(db_index=True)  # bucketed natural key
    source_timestamp = models.DateTimeField(null=True, blank=True)
    is_manual = models.BooleanField(default=False)  # D-07 admin override snapshot

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["source", "symbol", "fetched_at"], name="uniq_snapshot_bucket"
            )
        ]
        ordering = ["-fetched_at", "-id"]

    def __str__(self):
        return f"{self.symbol} {self.rate} @ {self.fetched_at:%Y-%m-%d %H:%M}"


class TseInstrument(models.Model):
    """Local, UNSCOPED TSETMC instrument index synced daily by
    sync_tse_instruments; the resolve @action queries THIS table only, never
    TSETMC in the request path (D-11 / Pitfall 4).

    A plain models.Model (NOT OwnedModel) — it holds only public market
    metadata (ticker / insCode / company), the same deliberate shared-index
    exception carved out for PriceSource in OwnedModel's docstring."""

    ins_code = models.CharField(max_length=32, unique=True)  # 17-digit TSETMC id
    ticker_l18 = models.CharField(max_length=64, db_index=True)  # Persian ticker (فولاد)
    name_l30 = models.CharField(max_length=200, blank=True, default="")  # company name
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.ticker_l18} ({self.ins_code})"


# ---------------------------------------------------------------------------
# OWNER-SCOPED holdings (OwnedModel).
# ---------------------------------------------------------------------------


class Asset(OwnedModel):
    """Generic owner-scoped holding (D-02): Phase 8 kinds currency|manual;
    Phase 9 adds gold/crypto/tse with NO schema change. `symbol` links a
    currency holding to the shared catalog."""

    kind = models.CharField(max_length=12, choices=ASSET_KIND_CHOICES)
    subtype = models.CharField(
        max_length=20, choices=MANUAL_SUBTYPE_CHOICES, blank=True, default=""
    )
    name = models.CharField(max_length=200)
    # Width 32 (not 12): a tse holding stores the 17-digit TSETMC insCode here
    # (Pitfall 2). "USD"/"EUR"/gold-keys/coin-symbols fit; "" for manual.
    symbol = models.CharField(max_length=32, blank=True, default="")
    # Quantity 30/8 (not 20/3) to be Phase-9-ready for crypto/gram fractions;
    # currency holdings use <=3 in practice. Decimal-only (D-13/Pitfall 1).
    quantity = models.DecimalField(max_digits=30, decimal_places=8, null=True, blank=True)
    cost_basis = models.DecimalField(max_digits=20, decimal_places=3, null=True, blank=True)
    cost_currency = models.CharField(
        max_length=10, choices=CURRENCY_CHOICES, blank=True, default=""
    )

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class ValuationSnapshot(OwnedModel):
    """APPEND-ONLY dated manual valuation (D-11). "Current value" = the latest
    by `as_of_date`. Read-only in the UI; a new value is appended via "Update
    valuation", never overwritten — preserving the appraisal audit trail."""

    asset = models.ForeignKey(Asset, on_delete=models.CASCADE, related_name="valuations")
    value = models.DecimalField(max_digits=20, decimal_places=3)
    currency = models.CharField(max_length=10, choices=CURRENCY_CHOICES)
    as_of_date = models.DateField(db_index=True)  # Gregorian calendar day, never DateTimeField
    note = models.CharField(max_length=500, blank=True, default="")

    class Meta:
        ordering = ["-as_of_date", "-id"]

    def __str__(self):
        return f"{self.asset_id} = {self.value} {self.currency} @ {self.as_of_date}"


class AssetQuantitySnapshot(OwnedModel):
    """APPEND-ONLY dated holding-quantity log (D-04). Asset.quantity is a mutable
    field, so a past-date holding quantity would otherwise be unrecoverable; this
    log makes it reconstructable from this phase's ship date forward. Mirrors
    ValuationSnapshot exactly — a new row is appended on create + on any quantity
    edit, never overwritten. "Quantity as of D" = the latest row by as_of_date<=D,
    falling back to the current Asset.quantity for pre-log dates (D-05 approximate)."""

    asset = models.ForeignKey(
        Asset, on_delete=models.CASCADE, related_name="quantity_snapshots"
    )
    # Absolute holding quantity — matches Asset.quantity precision (30/8).
    quantity = models.DecimalField(max_digits=30, decimal_places=8)
    as_of_date = models.DateField(db_index=True)  # Gregorian calendar day, never DateTimeField

    class Meta:
        ordering = ["-as_of_date", "-id"]

    def __str__(self):
        return f"{self.asset_id} qty {self.quantity} @ {self.as_of_date}"
