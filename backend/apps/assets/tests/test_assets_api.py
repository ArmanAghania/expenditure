"""Value-resolution integration tests for /api/assets/ (AssetSerializer, D-12).

Proves the server-side value pivot (ASSET-02), the last-known-value-when-stale
guarantee (ASSET-06 — value is NEVER null-because-crash / 500), the
never-fetched degradation, gain-only-with-a-cost-basis (Open Q1), and the
default_currency display pivot. Reuses the shared Phase-8 conftest fixtures
(price_source/fx_snapshot/currency_asset) + the root alice fixture.
"""
from decimal import Decimal

import pytest

from apps.assets import catalog
from apps.assets.models import Asset

LIST_URL = "/api/assets/"


def detail_url(pk):
    return f"/api/assets/{pk}/"


@pytest.mark.django_db
class TestAssetValueResolution:
    def test_currency_value_resolves(self, api_client, alice, currency_asset, fx_snapshot):
        # 5000 USD x 900000 (latest USD->IRR) = 4500000000, resolved server-side.
        api_client.force_authenticate(alice)
        resp = api_client.get(detail_url(currency_asset.id))
        assert resp.status_code == 200
        assert resp.data["value_irr"] == "4500000000"
        # alice's default_currency is IRR, so value == value_irr (identity pivot).
        assert resp.data["value"] == "4500000000"
        assert resp.data["is_stale"] is False
        assert resp.data["gain"] is None  # no cost_basis recorded

    def test_stale_still_returns_last_value(self, api_client, alice, currency_asset, fx_snapshot):
        # A failed fetch degrades the source to stale WITHOUT blanking the rate.
        catalog.record_failed_attempt(slug="freemarket_fx", symbol="USD")
        api_client.force_authenticate(alice)
        resp = api_client.get(detail_url(currency_asset.id))
        assert resp.status_code == 200
        # Last-known value is STILL returned (ASSET-06) — never null / never zero.
        assert resp.data["value_irr"] == "4500000000"
        assert resp.data["is_stale"] is True

    def test_never_fetched_is_stale(self, api_client, alice):
        # A currency holding whose symbol has NO catalog row at all.
        asset = Asset.objects.create(
            owner=alice, kind="currency", symbol="EUR", quantity=Decimal("100"), name="Euro"
        )
        api_client.force_authenticate(alice)
        resp = api_client.get(detail_url(asset.id))
        # Degrades to null, no 500 (T-08-availability) and is flagged stale.
        assert resp.status_code == 200
        assert resp.data["value_irr"] is None
        assert resp.data["value"] is None
        assert resp.data["is_stale"] is True

    def test_gain_only_with_cost_basis(self, api_client, alice, fx_snapshot):
        # Without a cost basis: gain is None.
        no_cost = Asset.objects.create(
            owner=alice, kind="currency", symbol="USD", quantity=Decimal("5000"), name="USD plain"
        )
        # With an IRR cost basis: gain = value_irr - cost_basis.
        with_cost = Asset.objects.create(
            owner=alice,
            kind="currency",
            symbol="USD",
            quantity=Decimal("5000"),
            name="USD with cost",
            cost_basis=Decimal("4000000000"),
            cost_currency="IRR",
        )
        api_client.force_authenticate(alice)
        assert api_client.get(detail_url(no_cost.id)).data["gain"] is None
        resp = api_client.get(detail_url(with_cost.id))
        # 4500000000 - 4000000000 = 500000000 (signed decimal string).
        assert resp.data["gain"] == "500000000"

    def test_currency_create_without_name_defaults_to_symbol(self, api_client, alice):
        # CR-01: the Add-Asset UI labels `name` optional for a currency holding.
        # A blank/omitted name must NOT 400 — it defaults to the symbol server-side.
        api_client.force_authenticate(alice)
        resp = api_client.post(
            LIST_URL,
            {"kind": "currency", "symbol": "USD", "quantity": "5000"},
            format="json",
        )
        assert resp.status_code == 201
        assert resp.data["name"] == "USD"
        assert Asset.objects.get(pk=resp.data["id"]).name == "USD"

    def test_currency_create_blank_name_defaults_to_symbol(self, api_client, alice):
        # The frontend sends name: "" (trimmed) for a currency holding — same path.
        api_client.force_authenticate(alice)
        resp = api_client.post(
            LIST_URL,
            {"kind": "currency", "symbol": "EUR", "quantity": "100", "name": ""},
            format="json",
        )
        assert resp.status_code == 201
        assert resp.data["name"] == "EUR"

    def test_undo_recreate_currency_holding_succeeds(self, api_client, alice, currency_asset):
        # The AssetsPage Undo path re-creates a deleted holding from its captured
        # fields (incl. the server-defaulted name). It must not hit the CR-01 400.
        api_client.force_authenticate(alice)
        resp = api_client.post(
            LIST_URL,
            {
                "kind": currency_asset.kind,
                "name": currency_asset.name,
                "symbol": currency_asset.symbol,
                "quantity": "5000",
            },
            format="json",
        )
        assert resp.status_code == 201
        assert resp.data["name"] == currency_asset.name

    def test_manual_create_without_name_rejected(self, api_client, alice):
        # A manual asset still requires a name (only currency defaults it).
        api_client.force_authenticate(alice)
        resp = api_client.post(
            LIST_URL,
            {"kind": "manual", "subtype": "vehicle", "initial_value": "500000000",
             "initial_currency": "IRR"},
            format="json",
        )
        assert resp.status_code == 400
        assert "name" in resp.data

    def test_default_currency_pivot(self, api_client, alice, currency_asset, fx_snapshot):
        # A USD-default user gets `value` display-converted; `value_irr` stays canonical.
        alice.settings.default_currency = "USD"
        alice.settings.save()
        api_client.force_authenticate(alice)
        resp = api_client.get(detail_url(currency_asset.id))
        assert resp.status_code == 200
        assert resp.data["value_irr"] == "4500000000"  # canonical IRR figure
        # 4500000000 IRR / 900000 (USD->IRR) = 5000 USD display value.
        assert resp.data["value"] == "5000"

    def test_currency_stale_when_display_currency_rate_stale(
        self, api_client, alice, price_source, fx_snapshot
    ):
        # WR-01: a fresh EUR holding shown in a USD display currency whose USD->IRR
        # rate is stale must surface is_stale=True — the shown figure divides by the
        # stale USD rate. `price_source`/`fx_snapshot` seed a FRESH USD source.
        from datetime import timedelta

        from django.utils import timezone

        from apps.assets.models import FxRateSnapshot, PriceSource

        # A FRESH EUR source so the holding's OWN axis is not stale.
        eur_source = PriceSource.objects.create(
            slug="freemarket_fx",
            symbol="EUR",
            quote_currency="IRR",
            last_price=Decimal("1000000"),
            last_successful_fetch_at=timezone.now(),
            last_attempt_at=timezone.now(),
            last_attempt_ok=True,
        )
        FxRateSnapshot.objects.create(
            source=eur_source, symbol="EUR", rate=Decimal("1000000"), fetched_at=timezone.now()
        )
        # Age the USD (display-currency) source past the staleness window.
        aged = timezone.now() - timedelta(hours=48)
        PriceSource.objects.filter(slug="freemarket_fx", symbol="USD").update(
            last_successful_fetch_at=aged, last_attempt_at=aged, last_attempt_ok=True
        )
        eur_asset = Asset.objects.create(
            owner=alice, kind="currency", symbol="EUR", quantity=Decimal("100"), name="EUR"
        )
        alice.settings.default_currency = "USD"
        alice.settings.save()
        api_client.force_authenticate(alice)
        resp = api_client.get(detail_url(eur_asset.id))
        assert resp.status_code == 200
        # EUR axis is fresh but the USD display pivot is stale -> stale overall.
        assert resp.data["is_stale"] is True
        # last_successful_fetch_at reflects the OLDEST (stale USD) input.
        assert resp.data["last_successful_fetch_at"] == aged.isoformat()


@pytest.mark.django_db
class TestPriceKindValueResolution:
    """Phase 9 (09-04): the KIND_SLUG generalization — gold/crypto/tse value +
    staleness resolve server-side exactly like currency (quantity x
    latest_rate(class_slug, symbol) -> IRR -> default_currency), tse staleness is
    market-hours-aware (ignore_age), and the serializer supplies per-kind display
    metadata as PLAIN strings (never a bilingual dict)."""

    def _seed_rate(self, slug, symbol, rate):
        from django.utils import timezone

        catalog.upsert_rate(
            slug=slug, symbol=symbol, rate=Decimal(rate), fetched_at=timezone.now()
        )

    def test_gold_value_resolves(self, api_client, alice):
        # 2 coin_emami x 300000000000 (latest gold rate) = 600000000000, server-side.
        self._seed_rate("gold", "coin_emami", "300000000000")
        gold = Asset.objects.create(
            owner=alice, kind="gold", symbol="coin_emami", quantity=Decimal("2"), name="Emami"
        )
        api_client.force_authenticate(alice)
        resp = api_client.get(detail_url(gold.id))
        assert resp.status_code == 200
        assert resp.data["value_irr"] == "600000000000"
        assert resp.data["value"] == "600000000000"  # IRR default -> identity pivot
        assert resp.data["is_stale"] is False

    def test_crypto_value_resolves(self, api_client, alice):
        # 0.5 BTC x 60000000000 (Rial, already -rls) = 30000000000.
        self._seed_rate("crypto", "BTC", "60000000000")
        crypto = Asset.objects.create(
            owner=alice, kind="crypto", symbol="BTC", quantity=Decimal("0.5"), name="Bitcoin"
        )
        api_client.force_authenticate(alice)
        resp = api_client.get(detail_url(crypto.id))
        assert resp.status_code == 200
        assert resp.data["value_irr"] == "30000000000"
        assert resp.data["is_stale"] is False

    def test_tse_value_resolves(self, api_client, alice):
        # 150 shares x 20000 IRR board price = 3000000.
        self._seed_rate("tse", "35425587644337450", "20000")
        tse = Asset.objects.create(
            owner=alice, kind="tse", symbol="35425587644337450", quantity=Decimal("150"), name="فولاد"
        )
        api_client.force_authenticate(alice)
        resp = api_client.get(detail_url(tse.id))
        assert resp.status_code == 200
        assert resp.data["value_irr"] == "3000000"

    def test_tse_ignore_age_not_stale_on_old_close(self, api_client, alice):
        # D-06: a weekend/evening tse last-close is aged but LEGITIMATELY current
        # (the beat only fires in trading hours) -> ignore_age drops the age axis.
        from datetime import timedelta

        from django.utils import timezone

        from apps.assets.models import PriceSource

        self._seed_rate("tse", "INS_OLD", "20000")
        aged = timezone.now() - timedelta(hours=72)
        PriceSource.objects.filter(slug="tse", symbol="INS_OLD").update(
            last_successful_fetch_at=aged, last_attempt_at=aged, last_attempt_ok=True
        )
        tse = Asset.objects.create(
            owner=alice, kind="tse", symbol="INS_OLD", quantity=Decimal("150"), name="X"
        )
        api_client.force_authenticate(alice)
        resp = api_client.get(detail_url(tse.id))
        assert resp.status_code == 200
        assert resp.data["is_stale"] is False  # aged but not stale (ignore_age)
        assert resp.data["value_irr"] == "3000000"  # last-known value still shown

    def test_tse_in_hours_failure_is_stale(self, api_client, alice):
        # A FAILED in-hours attempt still marks a tse source stale even with
        # ignore_age (the missing/failed guards run FIRST, D-06) — but the
        # last-known value is preserved (ASSET-06).
        self._seed_rate("tse", "INS_FAIL", "20000")
        catalog.record_failed_attempt(slug="tse", symbol="INS_FAIL")
        tse = Asset.objects.create(
            owner=alice, kind="tse", symbol="INS_FAIL", quantity=Decimal("10"), name="Y"
        )
        api_client.force_authenticate(alice)
        resp = api_client.get(detail_url(tse.id))
        assert resp.status_code == 200
        assert resp.data["is_stale"] is True
        assert resp.data["value_irr"] == "200000"  # last-known value, never blanked

    def test_price_kind_stale_still_returns_last_value(self, api_client, alice):
        # ASSET-06 for the new kinds: a stale gold rate still yields last-known.
        self._seed_rate("gold", "gold18k", "70000000")
        catalog.record_failed_attempt(slug="gold", symbol="gold18k")
        gold = Asset.objects.create(
            owner=alice, kind="gold", symbol="gold18k", quantity=Decimal("3"), name="Gold"
        )
        api_client.force_authenticate(alice)
        resp = api_client.get(detail_url(gold.id))
        assert resp.status_code == 200
        assert resp.data["is_stale"] is True
        assert resp.data["value_irr"] == "210000000"  # 3 x 70000000, last-known

    def test_price_kind_never_fetched_degrades_null(self, api_client, alice):
        # A crypto holding whose symbol has no catalog row -> null, no 500.
        crypto = Asset.objects.create(
            owner=alice, kind="crypto", symbol="ETH", quantity=Decimal("1"), name="Ether"
        )
        api_client.force_authenticate(alice)
        resp = api_client.get(detail_url(crypto.id))
        assert resp.status_code == 200
        assert resp.data["value_irr"] is None
        assert resp.data["is_stale"] is True

    def test_extreme_magnitude_holding_never_500s_the_list(self, api_client, alice):
        # WR-04 / ASSET-06: quantity is unbounded server-side, so an absurd holding
        # (quantity x rate) produced a figure that exceeded the DEFAULT 28-digit
        # Decimal context and raised InvalidOperation from quantize(), 500-ing the
        # ENTIRE asset list (one bad row broke every row). The list must return 200
        # and resolve the figure under the widened context instead of crashing.
        self._seed_rate("crypto", "BTC", "60000000000")  # ~6e10 IRR
        # 22 integer digits x 6e10 ~= 6e32 -> ~36 sig digits, over the 28-digit default.
        qty = Decimal("9999999999999999999999")
        Asset.objects.create(
            owner=alice, kind="crypto", symbol="BTC", quantity=qty, name="Absurd"
        )
        # A normal holding shares the list — it must still resolve, proving the extreme
        # row did not take the whole response down with it.
        self._seed_rate("gold", "coin_emami", "300000000000")
        Asset.objects.create(
            owner=alice, kind="gold", symbol="coin_emami", quantity=Decimal("2"), name="Emami"
        )
        api_client.force_authenticate(alice)
        resp = api_client.get(LIST_URL)
        assert resp.status_code == 200  # never a 500 (ASSET-06)
        rows = {row["name"]: row for row in resp.data["results"]}
        # The extreme figure resolves under the widened context (no scientific notation)...
        expected = str(f"{(qty * Decimal('60000000000')).normalize():f}")
        assert rows["Absurd"]["value_irr"] == expected
        # ...while the healthy row is unaffected (2 x 300000000000).
        assert rows["Emami"]["value_irr"] == "600000000000"

    def test_money_str_degrades_to_null_beyond_context_precision(self):
        # WR-04: a figure larger than even the widened 40-digit context degrades to
        # null (never raises), so no reachable magnitude can 500 a read.
        from apps.assets.serializers import money_str

        assert money_str(Decimal("1E45")) is None  # ~48 sig digits after quantize -> null
        # A representable extreme still round-trips as a plain (non-scientific) string.
        rendered = money_str(Decimal("6E32"))
        assert rendered is not None and "E" not in rendered
        assert Decimal(rendered) == Decimal("6E32")

    def test_display_metadata_supplied(self, api_client, alice, tse_instrument):
        # UI-SPEC §1b: the serializer SUPPLIES per-kind display metadata so the row
        # never hardcodes names. display_name is a PLAIN string|null — NEVER a dict.
        self._seed_rate("gold", "coin_emami", "300000000000")
        self._seed_rate("crypto", "BTC", "60000000000")
        self._seed_rate("tse", "35425587644337450", "20000")
        gold = Asset.objects.create(
            owner=alice, kind="gold", symbol="coin_emami", quantity=Decimal("2"), name="Emami"
        )
        crypto = Asset.objects.create(
            owner=alice, kind="crypto", symbol="BTC", quantity=Decimal("0.5"), name="BTC"
        )
        tse = Asset.objects.create(
            owner=alice, kind="tse", symbol="35425587644337450", quantity=Decimal("150"), name="فولاد"
        )
        api_client.force_authenticate(alice)

        g = api_client.get(detail_url(gold.id)).data
        assert g["display_name"] == "Emami coin"  # GOLD_INSTRUMENTS name_en fallback
        assert isinstance(g["display_name"], str) and not isinstance(g["display_name"], dict)
        assert g["unit"] == "coin"
        assert g["resolved_name"] is None  # only tse resolves a company name

        c = api_client.get(detail_url(crypto.id)).data
        assert c["display_name"] == "Bitcoin"  # CRYPTO_COINS name_en fallback
        assert isinstance(c["display_name"], str)
        assert c["unit"] == "BTC"  # the coin symbol

        t = api_client.get(detail_url(tse.id)).data
        # tse -> the server-supplied Persian company name (a proper noun), a PLAIN
        # string from the local TseInstrument index — NEVER an {en,fa} dict.
        assert t["display_name"] == "فولاد مبارکه اصفهان"
        assert isinstance(t["display_name"], str) and not isinstance(t["display_name"], dict)
        assert t["unit"] == "share"
        assert t["resolved_name"] == "فولاد مبارکه اصفهان"

    def test_currency_metadata_is_none(self, api_client, alice, currency_asset, fx_snapshot):
        # currency/manual carry no per-kind display metadata (client renders the name).
        api_client.force_authenticate(alice)
        resp = api_client.get(detail_url(currency_asset.id))
        assert resp.data["display_name"] is None
        assert resp.data["unit"] is None
        assert resp.data["resolved_name"] is None

    def test_gold_create_requires_symbol(self, api_client, alice):
        # The currency symbol-required invariant extends to the price-kinds.
        api_client.force_authenticate(alice)
        resp = api_client.post(
            LIST_URL, {"kind": "gold", "quantity": "2"}, format="json"
        )
        assert resp.status_code == 400
        assert "symbol" in resp.data

    def test_tse_create_without_name_defaults_to_symbol(self, api_client, alice):
        # A blank name defaults to the symbol for a price-kind (as for currency).
        api_client.force_authenticate(alice)
        resp = api_client.post(
            LIST_URL,
            {"kind": "tse", "symbol": "35425587644337450", "quantity": "150"},
            format="json",
        )
        assert resp.status_code == 201
        assert resp.data["name"] == "35425587644337450"
