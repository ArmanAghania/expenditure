"""Curated gold-instrument + crypto-coin constants (D-01/D-04).

These are Python constants, NOT tables — the same "constant-not-a-schema"
pattern as ASSET_KIND_CHOICES / CURRENCY_CHOICES. Each entry carries the source
key, the natural unit, and a bilingual display name so a new instrument / coin
is a one-line addition here with no migration. The adapters iterate these for
their symbol sets; the serializer reads the display metadata for the row.
"""

# Catalog symbol -> {source key on bonbast /json, natural unit, bilingual name,
# i18n key}. Priced DIRECTLY in IRR after the bonbast Toman ×10 normalization
# happens in GoldAdapter (D-12). Extendable without a schema change.
GOLD_INSTRUMENTS: dict[str, dict] = {
    "gold18k": {
        "key": "gol18",
        "unit": "gram",
        "name_en": "18k gold (per gram)",
        "name_fa": "طلای ۱۸ عیار",
        "i18n": "instrument.gold18k",
    },
    "coin_emami": {
        "key": "emami1",
        "unit": "coin",
        "name_en": "Emami coin",
        "name_fa": "سکه امامی",
        "i18n": "instrument.coinEmami",
    },
    "coin_bahar": {
        "key": "azadi1",
        "unit": "coin",
        "name_en": "Bahar Azadi coin",
        "name_fa": "سکه بهار آزادی",
        "i18n": "instrument.coinBahar",
    },
    "coin_half": {
        "key": "azadi1_2",
        "unit": "coin",
        "name_en": "Half coin",
        "name_fa": "نیم‌سکه",
        "i18n": "instrument.coinHalf",
    },
    "coin_quarter": {
        "key": "azadi1_4",
        "unit": "coin",
        "name_en": "Quarter coin",
        "name_fa": "ربع‌سکه",
        "i18n": "instrument.coinQuarter",
    },
}

# Catalog symbol -> {Nobitex `-rls` pair, bilingual name, i18n key}. Nobitex
# quotes Rial directly (`-rls`) so CryptoAdapter applies NO ×10 (D-12). Locked
# to the three coins that have UI-SPEC coin.* copy keys; more coins are a later
# constant-only addition (Deferred), never a schema change.
CRYPTO_COINS: dict[str, dict] = {
    "BTC": {
        "pair": "btc-rls",
        "name_en": "Bitcoin",
        "name_fa": "بیت‌کوین",
        "i18n": "coin.btc",
    },
    "ETH": {
        "pair": "eth-rls",
        "name_en": "Ethereum",
        "name_fa": "اتریوم",
        "i18n": "coin.eth",
    },
    "USDT": {
        "pair": "usdt-rls",
        "name_en": "Tether",
        "name_fa": "تتر",
        "i18n": "coin.usdt",
    },
}


def gold_symbols() -> list[str]:
    """The curated gold catalog symbols (the tasks/serializer iterate these)."""
    return list(GOLD_INSTRUMENTS.keys())


def crypto_symbols() -> list[str]:
    """The curated crypto catalog symbols (the tasks/serializer iterate these)."""
    return list(CRYPTO_COINS.keys())
