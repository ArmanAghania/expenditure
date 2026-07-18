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
from decimal import Decimal, InvalidOperation, localcontext

from django.db import transaction
from rest_framework import serializers

from apps.users.models import CURRENCY_CHOICES

from . import catalog
from .instruments import CRYPTO_COINS, GOLD_INSTRUMENTS
from .models import Asset, PriceSource, TseInstrument, ValuationSnapshot

# The shared FX catalog slug (08-01). All currency symbol->IRR rates live under
# it AND it is the display-pivot slug for the default_currency conversion.
FX_SLUG = "freemarket_fx"
# Phase 9 (D-09): a price-kind asset resolves its own value/staleness against its
# OWN catalog class slug (gold/crypto/tse are all quoted directly in IRR). The
# single Phase-8 FX_SLUG branch generalizes into this kind->slug map so the value
# chain — which already iterates symbol sets — extends with no shape change.
KIND_SLUG = {"currency": FX_SLUG, "gold": "gold", "crypto": "crypto", "tse": "tse"}
# The kinds whose value is quantity x a live catalog rate (vs manual snapshots).
PRICE_KINDS = ("currency", "gold", "crypto", "tse")
# Money ceiling shared with Account (20,3). Values are quantized to it before
# stringification so the wire format is a stable, plain decimal string.
MONEY_QUANTUM = Decimal("0.001")


def money_str(value):
    """Render a money Decimal as a plain decimal string — never float, never
    scientific notation, trailing zeros trimmed. `None` passes through so a
    stale/never-fetched read surfaces as null WITHOUT crashing (ASSET-06)."""
    if value is None:
        return None
    # `quantity` (DecimalField max_digits=30) is unbounded server-side, so an absurd
    # holding (quantity x rate) can exceed the default 28-digit Decimal context and
    # raise InvalidOperation from quantize() — that would 500 the ENTIRE asset list
    # (one bad row breaks every row), violating the ASSET-06 "a read NEVER 500s"
    # guarantee (WR-04). Quantize under a local high-precision context and, if even
    # that overflows, degrade the single figure to null rather than crash the read.
    try:
        with localcontext() as ctx:
            ctx.prec = 40
            normalized = value.quantize(MONEY_QUANTUM).normalize()
    except InvalidOperation:
        return None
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
    # Per-kind display metadata the ROW reads so it never hardcodes names
    # (UI-SPEC §1b). ALL three are a plain `str | None` — NEVER a bilingual
    # {en,fa} dict: 09-02 types them `string | null` and 09-06 renders
    # display_name as a plain label (an object would render `[object Object]`).
    # tse = server-supplied Persian company name (a proper noun); gold/crypto
    # return a locale-neutral English fallback (rows localize client-side via the
    # instrument.*/coin.* i18n keys).
    display_name = serializers.SerializerMethodField()
    unit = serializers.SerializerMethodField()
    resolved_name = serializers.SerializerMethodField()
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
            "display_name",
            "unit",
            "resolved_name",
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

    def _rate_to_irr(self, symbol, slug=FX_SLUG):
        """symbol -> IRR conversion rate under `slug` (the FX slug by default; a
        price-kind passes its own KIND_SLUG class). IRR passes through as 1 (an
        IRR value needs no catalog rate — Open Q3). Returns None when the catalog
        has no rate yet (never-fetched) so the caller degrades to null, never
        crashes."""
        if not symbol or symbol == "IRR":
            return Decimal(1)
        return catalog.latest_rate(slug=slug, symbol=symbol)

    def _latest_snapshot(self, obj):
        """The latest ValuationSnapshot by as_of_date (Meta.ordering handles the
        sort). Reads the prefetch cache — no extra query in the list path."""
        snapshots = list(obj.valuations.all())
        return snapshots[0] if snapshots else None

    def _value_irr(self, obj):
        """Canonical IRR value as a Decimal (or None). Price-kinds
        (currency/gold/crypto/tse): quantity x latest symbol->IRR rate under the
        kind's own catalog slug (gold/crypto/tse are all quoted directly in IRR —
        D-09). Manual: latest snapshot value converted to IRR. Returns None (never
        raises) when the required catalog rate is missing (ASSET-06 degrade)."""
        if obj.kind in PRICE_KINDS:
            if obj.quantity is None:
                return None
            rate = self._rate_to_irr(obj.symbol, KIND_SLUG[obj.kind])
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
        """The `(slug, symbol, ignore_age)` catalog triples the DISPLAYED value
        depends on (WR-01/D-06).

        A shown figure is only as fresh as its stalest input, and the display
        pivot divides by the `default_currency` symbol->IRR rate. So staleness /
        last-fetch attribution must cover BOTH the asset's OWN rate symbol
        (attributed to its own KIND_SLUG class, with `ignore_age=True` for tse so
        a legitimate weekend last-close isn't falsely stale — D-06) AND — when the
        display currency is non-IRR — the `default_currency` FX pivot rate
        (always age-based, FX_SLUG). IRR needs no catalog rate (identity)."""
        triples = set()
        if obj.kind in PRICE_KINDS:
            if obj.symbol and obj.symbol != "IRR":
                triples.add((KIND_SLUG[obj.kind], obj.symbol, obj.kind == "tse"))
        else:
            snapshot = self._latest_snapshot(obj)
            if snapshot is not None and snapshot.currency != "IRR":
                triples.add((FX_SLUG, snapshot.currency, False))
        default_currency = self._default_currency()
        if default_currency != "IRR":
            triples.add((FX_SLUG, default_currency, False))  # age-based FX pivot
        return triples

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
            catalog.catalog_is_stale(slug=slug, symbol=symbol, ignore_age=ignore_age)
            for slug, symbol, ignore_age in self._value_source_symbols(obj)
        )

    def get_last_successful_fetch_at(self, obj):
        # The OLDEST successful-fetch timestamp across every source the shown
        # value depends on (ISO) — the figure is only as fresh as its stalest
        # input (WR-01). None for an IRR-only asset that needs no catalog rate.
        timestamps = []
        for slug, symbol, _ignore_age in self._value_source_symbols(obj):
            source = PriceSource.objects.filter(slug=slug, symbol=symbol).first()
            if source is not None and source.last_successful_fetch_at is not None:
                timestamps.append(source.last_successful_fetch_at)
        if not timestamps:
            return None
        return min(timestamps).isoformat()

    # ------------------------------------------------ per-kind display metadata
    def _tse_company_name(self, obj):
        """The resolved tse company name — a PLAIN single-language string (a
        proper noun). Prefers the health row's `display_name` (homed there by the
        refresh task, 09-05), falling back to the local `TseInstrument` index
        (09-01). Returns None when neither is populated. NEVER a dict."""
        source = PriceSource.objects.filter(slug="tse", symbol=obj.symbol).first()
        if source is not None and source.display_name:
            return source.display_name
        instrument = TseInstrument.objects.filter(ins_code=obj.symbol).first()
        if instrument is not None and instrument.name_l30:
            return instrument.name_l30
        return None

    def get_display_name(self, obj):
        # A plain str|None the row renders as a label — NEVER an {en,fa} dict.
        if obj.kind == "tse":
            return self._tse_company_name(obj)
        if obj.kind == "gold":
            meta = GOLD_INSTRUMENTS.get(obj.symbol)
            return meta["name_en"] if meta else None  # locale-neutral fallback
        if obj.kind == "crypto":
            meta = CRYPTO_COINS.get(obj.symbol)
            return meta["name_en"] if meta else None  # locale-neutral fallback
        return None

    def get_unit(self, obj):
        # The natural quantity unit for the row (gram/coin/coin-symbol/share).
        if obj.kind == "gold":
            meta = GOLD_INSTRUMENTS.get(obj.symbol)
            return meta["unit"] if meta else None
        if obj.kind == "crypto":
            return obj.symbol or None  # the coin symbol (BTC/ETH/USDT)
        if obj.kind == "tse":
            return "share"
        return None

    def get_resolved_name(self, obj):
        # The tse company name specifically (None for every other kind).
        if obj.kind == "tse":
            return self._tse_company_name(obj)
        return None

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
            if kind in PRICE_KINDS and not attrs.get("symbol"):
                # The currency invariant extends to gold/crypto/tse — a price-kind
                # holding is worthless without the catalog symbol it prices against.
                raise serializers.ValidationError(
                    {"symbol": ["A price-tracked asset requires a symbol."]}
                )
        # CR-01: a blank/omitted name is valid for a PRICE-KIND holding — default
        # it to the symbol server-side so the UI's "optional name" contract holds.
        # A manual asset must still carry a name.
        if self.instance is None:
            if not (attrs.get("name") or "").strip():
                if kind in PRICE_KINDS:
                    # symbol is guaranteed non-blank for price-kinds (checked above).
                    attrs["name"] = attrs.get("symbol") or ""
                else:
                    raise serializers.ValidationError(
                        {"name": ["This field may not be blank."]}
                    )
        elif "name" in attrs and not (attrs.get("name") or "").strip():
            # Update: only act when name is EXPLICITLY sent blank (a PATCH that
            # omits name leaves the stored name untouched).
            if kind in PRICE_KINDS:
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
