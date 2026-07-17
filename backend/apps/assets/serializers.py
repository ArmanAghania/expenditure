"""Assets HTTP contract (ASSET-02/05/06, D-12 pivot boundary).

This module is the ONE place currency/valuation arithmetic happens — the
frontend (08-02) does zero conversion math. `AssetSerializer` resolves an
asset's value server-side (quantity x latest catalog rate -> IRR, then
display-converted to the requesting user's `default_currency`) and returns
decimal STRINGS (never float — Pitfall 1 / D-13). Every value read degrades
gracefully to the last-known value when the shared catalog is stale/empty; a
read NEVER returns null-because-crash or a 500 (ASSET-06 non-negotiable).

`ValuationSnapshot` is append-only (D-11): there is no update path here, and
the viewset's `valuations` @action only ever appends — a latest-rate change
can never rewrite a past snapshot's stored value (Pitfall 2 / snapshot-safe).
"""
from datetime import date
from decimal import Decimal

from django.db import transaction
from rest_framework import serializers

from apps.users.models import CURRENCY_CHOICES

from . import catalog
from .models import Asset, PriceSource, ValuationSnapshot

# The shared FX catalog slug (08-01). All symbol->IRR rates live under it.
FX_SLUG = "freemarket_fx"
# Money ceiling shared with Account (20,3). Values are quantized to it before
# stringification so the wire format is a stable, plain decimal string.
MONEY_QUANTUM = Decimal("0.001")


def money_str(value):
    """Render a money Decimal as a plain decimal string — never float, never
    scientific notation, trailing zeros trimmed. `None` passes through so a
    stale/never-fetched read surfaces as null WITHOUT crashing (ASSET-06)."""
    if value is None:
        return None
    normalized = value.quantize(MONEY_QUANTUM).normalize()
    # normalize() can yield exponent form for large integral values (4.5E+9) or
    # small ones (5E+3); the "f" format spec expands it back to a plain,
    # non-scientific decimal string ("4500000000" / "5000") with no trailing
    # zeros. str() pins the result to a plain wire string (never float — D-13).
    return str(f"{normalized:f}")


class ValuationSnapshotSerializer(serializers.ModelSerializer):
    """Append-only dated valuation (D-11). No update path is exposed — the
    `valuations` @action only ever appends a new dated row; prior rows are
    immutable (Pitfall 2). `value` must be positive."""

    class Meta:
        model = ValuationSnapshot
        fields = ["id", "value", "currency", "as_of_date", "note", "owner", "created_at"]
        read_only_fields = ["owner", "created_at"]

    def validate_value(self, value):
        if value <= 0:
            raise serializers.ValidationError("Value must be greater than zero.")
        return value


class AssetSerializer(serializers.ModelSerializer):
    """Owner-scoped holding with server-resolved value (D-12 pivot boundary).

    `value_irr` is the canonical IRR figure (quantity x latest symbol->IRR rate
    for a currency holding, or the latest ValuationSnapshot converted to IRR for
    a manual one). `value` is `value_irr` display-converted to the requesting
    user's `default_currency` (identity when default is IRR). `gain` is only
    present when a `cost_basis` is set. `is_stale` + `last_successful_fetch_at`
    surface the health of the catalog rate the value depends on. Every money
    field is a decimal STRING or null — never a float, never a crash.
    """

    # Name is required non-blank at the model level, but the Add-Asset UI labels
    # it OPTIONAL for a currency holding (CR-01). Relax it to blank/omittable at
    # the field level and default a blank currency name to the symbol in
    # `validate()` — so the UI contract can never 400 on a field it calls
    # optional. Manual assets still require a name (re-enforced in validate()).
    name = serializers.CharField(max_length=200, required=False, allow_blank=True)

    # Computed, read-only (D-12: all conversion arithmetic is server-side).
    value = serializers.SerializerMethodField()
    value_irr = serializers.SerializerMethodField()
    gain = serializers.SerializerMethodField()
    is_stale = serializers.SerializerMethodField()
    last_successful_fetch_at = serializers.SerializerMethodField()
    valuations = ValuationSnapshotSerializer(many=True, read_only=True)

    # Write-only seed for the atomic manual-create (ASSET-05). A manual asset is
    # created together with its FIRST ValuationSnapshot in one request.
    initial_value = serializers.DecimalField(
        max_digits=20, decimal_places=3, write_only=True, required=False, min_value=Decimal("0.001")
    )
    initial_currency = serializers.ChoiceField(
        choices=CURRENCY_CHOICES, write_only=True, required=False
    )
    initial_as_of_date = serializers.DateField(write_only=True, required=False)
    initial_note = serializers.CharField(
        max_length=500, write_only=True, required=False, allow_blank=True, default=""
    )

    class Meta:
        model = Asset
        fields = [
            "id",
            "kind",
            "subtype",
            "name",
            "symbol",
            "quantity",
            "cost_basis",
            "cost_currency",
            "value",
            "value_irr",
            "gain",
            "is_stale",
            "last_successful_fetch_at",
            "valuations",
            "initial_value",
            "initial_currency",
            "initial_as_of_date",
            "initial_note",
            "owner",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["owner", "created_at", "updated_at"]

    # ------------------------------------------------------------------ helpers
    def _default_currency(self):
        """The requesting user's display currency (D-12 pivot target). Defaults
        to IRR when there is no authenticated request (e.g. a direct serialize)."""
        request = self.context.get("request")
        if request is None or not getattr(request.user, "is_authenticated", False):
            return "IRR"
        return getattr(getattr(request.user, "settings", None), "default_currency", "IRR")

    def _rate_to_irr(self, symbol):
        """symbol -> IRR conversion rate. IRR passes through as 1 (an IRR value
        needs no catalog rate — Open Q3). Returns None when the catalog has no
        rate yet (never-fetched) so the caller degrades to null, never crashes."""
        if not symbol or symbol == "IRR":
            return Decimal(1)
        return catalog.latest_rate(slug=FX_SLUG, symbol=symbol)

    def _latest_snapshot(self, obj):
        """The latest ValuationSnapshot by as_of_date (Meta.ordering handles the
        sort). Reads the prefetch cache — no extra query in the list path."""
        snapshots = list(obj.valuations.all())
        return snapshots[0] if snapshots else None

    def _value_irr(self, obj):
        """Canonical IRR value as a Decimal (or None). Currency: quantity x
        latest symbol->IRR rate. Manual: latest snapshot value converted to IRR.
        Returns None (never raises) when the required catalog rate is missing."""
        if obj.kind == "currency":
            if obj.quantity is None:
                return None
            rate = self._rate_to_irr(obj.symbol)
            if rate is None:
                return None  # never-fetched source -> last-known is null, no crash
            return obj.quantity * rate
        # manual: current value is the latest dated snapshot, converted to IRR.
        snapshot = self._latest_snapshot(obj)
        if snapshot is None:
            return None
        rate = self._rate_to_irr(snapshot.currency)
        if rate is None:
            return None
        return snapshot.value * rate

    def _pivot_to_default(self, value_irr, default_currency):
        """Display-convert an IRR figure to the user's default_currency. Identity
        when default is IRR (never stale on that axis). Divides by the default
        currency's symbol->IRR rate; returns None if that rate is unavailable."""
        if value_irr is None:
            return None
        if default_currency == "IRR":
            return value_irr
        rate = catalog.latest_rate(slug=FX_SLUG, symbol=default_currency)
        if rate is None or rate == 0:
            return None
        return value_irr / rate

    def _value_source_symbols(self, obj):
        """The non-IRR catalog symbols the DISPLAYED value depends on (WR-01).

        A shown figure is only as fresh as its stalest input, and the display
        pivot divides by the `default_currency` symbol->IRR rate. So staleness /
        last-fetch attribution must cover BOTH the asset's own rate symbol AND —
        when the user's display currency is a non-IRR currency — the
        `default_currency` pivot rate. IRR needs no catalog rate (identity)."""
        symbols = set()
        if obj.kind == "currency":
            if obj.symbol and obj.symbol != "IRR":
                symbols.add(obj.symbol)
        else:
            snapshot = self._latest_snapshot(obj)
            if snapshot is not None and snapshot.currency != "IRR":
                symbols.add(snapshot.currency)
        default_currency = self._default_currency()
        if default_currency != "IRR":
            symbols.add(default_currency)
        return symbols

    # ------------------------------------------------------------ method fields
    def get_value_irr(self, obj):
        return money_str(self._value_irr(obj))

    def get_value(self, obj):
        return money_str(self._pivot_to_default(self._value_irr(obj), self._default_currency()))

    def get_gain(self, obj):
        # Gain only exists when a cost basis was recorded (Open Q1). cost_currency
        # defaults to IRR so the subtraction is snapshot-safe.
        if obj.cost_basis is None:
            return None
        value_irr = self._value_irr(obj)
        if value_irr is None:
            return None
        rate = self._rate_to_irr(obj.cost_currency or "IRR")
        if rate is None:
            return None
        return money_str(value_irr - obj.cost_basis * rate)

    def get_is_stale(self, obj):
        # Stale when ANY catalog rate the shown value depends on is stale — the
        # asset's own symbol AND the non-IRR display-currency pivot (WR-01). An
        # IRR-only asset shown in IRR depends on no catalog rate and is never
        # stale (Open Q3): _value_source_symbols is empty -> any([]) is False.
        return any(
            catalog.catalog_is_stale(slug=FX_SLUG, symbol=symbol)
            for symbol in self._value_source_symbols(obj)
        )

    def get_last_successful_fetch_at(self, obj):
        # The OLDEST successful-fetch timestamp across every source the shown
        # value depends on (ISO) — the figure is only as fresh as its stalest
        # input (WR-01). None for an IRR-only asset that needs no catalog rate.
        timestamps = []
        for symbol in self._value_source_symbols(obj):
            source = PriceSource.objects.filter(slug=FX_SLUG, symbol=symbol).first()
            if source is not None and source.last_successful_fetch_at is not None:
                timestamps.append(source.last_successful_fetch_at)
        if not timestamps:
            return None
        return min(timestamps).isoformat()

    # ------------------------------------------------------------------ writes
    def validate(self, attrs):
        # kind is immutable post-create (D-02); read it from attrs on create,
        # from the instance on update.
        kind = attrs.get("kind") if self.instance is None else self.instance.kind
        # Create-only invariants (ASSET-05 / D-02).
        if self.instance is None:
            if kind == "manual" and attrs.get("initial_value") is None:
                raise serializers.ValidationError(
                    {"initial_value": ["A manual asset requires an initial valuation."]}
                )
            if kind == "currency" and not attrs.get("symbol"):
                raise serializers.ValidationError(
                    {"symbol": ["A currency asset requires a symbol."]}
                )
        # CR-01: a blank/omitted name is valid for a CURRENCY holding — default it
        # to the symbol server-side so the UI's "optional name" contract holds.
        # A manual asset must still carry a name.
        if self.instance is None:
            if not (attrs.get("name") or "").strip():
                if kind == "currency":
                    # symbol is guaranteed non-blank for currency (checked above).
                    attrs["name"] = attrs.get("symbol") or ""
                else:
                    raise serializers.ValidationError(
                        {"name": ["This field may not be blank."]}
                    )
        elif "name" in attrs and not (attrs.get("name") or "").strip():
            # Update: only act when name is EXPLICITLY sent blank (a PATCH that
            # omits name leaves the stored name untouched).
            if kind == "currency":
                attrs["name"] = self.instance.symbol or attrs.get("symbol") or self.instance.name
            else:
                raise serializers.ValidationError(
                    {"name": ["This field may not be blank."]}
                )
        return attrs

    def create(self, validated_data):
        # Pull the manual seed inputs out before the Asset is created.
        initial_value = validated_data.pop("initial_value", None)
        initial_currency = validated_data.pop("initial_currency", None)
        initial_as_of_date = validated_data.pop("initial_as_of_date", None)
        initial_note = validated_data.pop("initial_note", "")
        # Open Q1: a cost basis without an explicit currency defaults to IRR so
        # gain = value_irr - cost_basis is always snapshot-safe.
        if validated_data.get("cost_basis") is not None and not validated_data.get("cost_currency"):
            validated_data["cost_currency"] = "IRR"
        # ASSET-05: the Asset and its FIRST ValuationSnapshot commit together.
        with transaction.atomic():
            asset = super().create(validated_data)
            if asset.kind == "manual" and initial_value is not None:
                ValuationSnapshot.objects.create(
                    owner=asset.owner,
                    asset=asset,
                    value=initial_value,
                    currency=initial_currency or "IRR",
                    as_of_date=initial_as_of_date or date.today(),
                    note=initial_note or "",
                )
        return asset

    def update(self, instance, validated_data):
        # Seed fields are create-only — never let a PATCH rewrite valuation state
        # (append-only, D-11). kind is immutable post-create (D-02 classification).
        for field in ("initial_value", "initial_currency", "initial_as_of_date", "initial_note", "kind"):
            validated_data.pop(field, None)
        return super().update(instance, validated_data)
