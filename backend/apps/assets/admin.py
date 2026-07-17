from django.contrib import admin
from django.utils import timezone

from apps.core.admin import OwnedModelAdmin, admin_site

from . import catalog
from .models import (
    Asset,
    FxRateSnapshot,
    PriceSource,
    TseInstrument,
    ValuationSnapshot,
)


class AssetAdmin(OwnedModelAdmin):
    list_display = ("name", "kind", "symbol", "quantity")
    list_filter = ("kind", "subtype")


class ValuationSnapshotAdmin(OwnedModelAdmin):
    list_display = ("asset", "value", "currency", "as_of_date")
    list_filter = ("currency",)
    # Scope the asset dropdown to the row's owner (Pitfall 7).
    owner_scoped_fk_fields = ("asset",)


class PriceSourceAdmin(admin.ModelAdmin):
    """UNSCOPED by design — the catalog holds no owner data (plain ModelAdmin)."""

    list_display = (
        "slug",
        "symbol",
        "quote_currency",
        "last_price",
        "last_successful_fetch_at",
        "last_attempt_ok",
        "is_active",
    )
    list_filter = ("slug", "is_active", "last_attempt_ok")


class FxRateSnapshotAdmin(admin.ModelAdmin):
    """UNSCOPED catalog admin + the D-07 manual-rate-override surface.

    A hand-entered snapshot is routed through the SAME `catalog.upsert_rate`
    write path (flagged manual) that the fetch task uses — so it bumps the
    PriceSource health row and the catalog cannot tell it apart from a fetched
    rate. This de-risks the scraper and lets the app work if the source is down."""

    list_display = ("source", "symbol", "rate", "fetched_at", "is_manual")
    list_filter = ("source", "is_manual")

    def save_model(self, request, obj, form, change):
        snapshot = catalog.upsert_rate(
            slug=obj.source.slug,
            symbol=obj.symbol,
            rate=obj.rate,
            fetched_at=obj.fetched_at or timezone.now(),
            source_timestamp=obj.source_timestamp,
            is_manual=True,
        )
        # WR-03: bind the canonical (bucketed) snapshot back onto `obj` so the
        # admin's LogEntry (object_id) and post-save redirect resolve to a REAL
        # row. Without this obj.pk stays None -> object_id="None" and a 404 on
        # "Save and continue editing" / "Save and add another".
        obj.pk = snapshot.pk
        obj.id = snapshot.pk
        obj.fetched_at = snapshot.fetched_at


class TseInstrumentAdmin(admin.ModelAdmin):
    """UNSCOPED by design — the local TSETMC index holds only public market
    metadata (ticker / insCode / company), no owner data (plain ModelAdmin)."""

    list_display = ("ticker_l18", "ins_code", "name_l30", "updated_at")
    search_fields = ("ticker_l18", "ins_code", "name_l30")


admin_site.register(Asset, AssetAdmin)
admin_site.register(ValuationSnapshot, ValuationSnapshotAdmin)
admin_site.register(PriceSource, PriceSourceAdmin)
admin_site.register(FxRateSnapshot, FxRateSnapshotAdmin)
admin_site.register(TseInstrument, TseInstrumentAdmin)
