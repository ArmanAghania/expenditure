"""EXPORT-01 — the synchronous CSV export (an in-memory ZIP of four per-entity
CSVs) served by ExportView. These prove the load-bearing controls (RESEARCH
§CSV/ZIP Export + §Security Domain, threat_model):

- ZIP shape: exactly {accounts,transactions,cheques,assets}.csv, member names
  are the HARDCODED constants (no path traversal, V12).
- Each CSV is utf-8-sig (BOM present) so Persian renders in Excel.
- Every dated row carries BOTH a Gregorian ISO and a Jalali column.
- Money is raw str(Decimal) (no thousands separators, no currency symbol).
- Headers are localized per user.settings.locale (fa vs en differ).
- The ZIP holds ONLY the requesting user's rows (Pitfall 7 — a data-exfil vector).
- ExportView is IsAuthenticated (unauth -> 401/403) and returns an
  application/zip attachment.
"""
import csv
import io
import zipfile
from datetime import date
from decimal import Decimal

import pytest

from apps.accounting.models import Account, Category, Transaction
from apps.assets.models import Asset, ValuationSnapshot
from apps.cheques.models import Cheque
from apps.reporting import export

EXPORT_URL = "/api/reporting/export/"
BOM = b"\xef\xbb\xbf"
MEMBERS = {"accounts.csv", "transactions.csv", "cheques.csv", "assets.csv"}


def _read_members(data):
    zf = zipfile.ZipFile(io.BytesIO(data))
    return {name: zf.read(name) for name in zf.namelist()}


def _rows(raw):
    """Decode a utf-8-sig CSV member into a list of rows (BOM stripped by codec)."""
    text = raw.decode("utf-8-sig")
    return list(csv.reader(io.StringIO(text)))


@pytest.fixture
def alice_data(alice):
    """A minimal but complete owned dataset for alice across all four entities."""
    acct = Account.objects.create(
        owner=alice, name="Alice Checking", currency="IRR",
        opening_balance=Decimal("1000.000"),
    )
    cat = Category.objects.create(owner=alice, name="Groceries", category_type="expense")
    txn = Transaction.objects.create(
        owner=alice, kind="expense", account=acct, category=cat,
        amount=Decimal("-250.500"), date=date(2024, 3, 20), note="market",
    )
    cheque = Cheque.objects.create(
        owner=alice, direction="issued", counterparty="Vendor",
        amount=Decimal("500.000"), currency="IRR", due_date=date(2024, 4, 10),
        bank_name="Melli", cheque_number="CHQ-1",
    )
    asset = Asset.objects.create(
        owner=alice, kind="manual", subtype="other", name="Painting",
        cost_basis=Decimal("300.000"), cost_currency="IRR",
    )
    ValuationSnapshot.objects.create(
        owner=alice, asset=asset, value=Decimal("777.000"), currency="IRR",
        as_of_date=date(2024, 3, 1),
    )
    return {"acct": acct, "txn": txn, "cheque": cheque, "asset": asset}


@pytest.mark.django_db
class TestBuildExportZip:
    def test_zip_shape(self, alice, alice_data):
        members = _read_members(export.build_export_zip(alice, "fa"))
        assert set(members) == MEMBERS

    def test_no_path_traversal(self, alice, alice_data):
        # Member names are the hardcoded module constants — never user input.
        assert export.ACCOUNTS_CSV == "accounts.csv"
        assert export.TRANSACTIONS_CSV == "transactions.csv"
        assert export.CHEQUES_CSV == "cheques.csv"
        assert export.ASSETS_CSV == "assets.csv"
        members = _read_members(export.build_export_zip(alice, "en"))
        for name in members:
            assert "/" not in name and ".." not in name

    def test_utf8_bom_present(self, alice, alice_data):
        members = _read_members(export.build_export_zip(alice, "fa"))
        for name, raw in members.items():
            assert raw.startswith(BOM), f"{name} missing UTF-8 BOM"

    def test_dual_date_columns(self, alice, alice_data):
        members = _read_members(export.build_export_zip(alice, "en"))
        rows = _rows(members["transactions.csv"])
        header, data = rows[0], rows[1:]
        # both a Gregorian and a Jalali date column exist...
        assert any("gregorian" in h.lower() for h in header)
        assert any("jalali" in h.lower() for h in header)
        # ...and the row carries both values (the txn is dated 2024-03-20 = 1403-01-01).
        row = data[0]
        assert "2024-03-20" in row
        assert "1403-01-01" in row

    def test_raw_decimal_money(self, alice, alice_data):
        members = _read_members(export.build_export_zip(alice, "en"))
        rows = _rows(members["transactions.csv"])
        header, data = rows[0], rows[1:]
        amount_idx = header.index("amount")
        cell = data[0][amount_idx]
        # raw str(Decimal) — no thousands separators, no currency symbol.
        assert cell == str(alice_data["txn"].amount)
        assert "," not in cell

    def test_localized_headers(self, alice, alice_data):
        en = _rows(_read_members(export.build_export_zip(alice, "en"))["accounts.csv"])[0]
        fa = _rows(_read_members(export.build_export_zip(alice, "fa"))["accounts.csv"])[0]
        assert en != fa  # fa vs en produce different header strings
        # a Persian header carries non-ASCII glyphs; the English one is ASCII.
        assert all(ord(ch) < 128 for h in en for ch in h)
        assert any(ord(ch) > 128 for h in fa for ch in h)

    def test_csv_formula_injection_neutralized(self, alice):
        # WR-04: a free-text field beginning with a formula trigger (= + - @) is
        # executed as a formula when the CSV is opened in Excel/LibreOffice. Such a
        # cell must be prefixed with a single quote so it renders as literal text.
        Account.objects.create(
            owner=alice, name='=HYPERLINK("http://evil","click")', currency="IRR",
            opening_balance=Decimal("0.000"),
        )
        rows = _rows(_read_members(export.build_export_zip(alice, "en"))["accounts.csv"])
        header, data = rows[0], rows[1:]
        name_idx = header.index("name")
        cell = data[0][name_idx]
        # Neutralized: leading quote, no longer starts with the formula trigger.
        assert cell.startswith("'=")
        assert not cell.startswith("=")
        # The original text is preserved verbatim after the guard quote.
        assert cell == '\'=HYPERLINK("http://evil","click")'

    def test_raw_money_column_not_quote_prefixed(self, alice):
        # A negative money value ("-...") must round-trip exactly -- the money column
        # is NOT passed through the free-text sanitizer, so no leading quote is added.
        acct = Account.objects.create(
            owner=alice, name="Overdraft", currency="IRR",
            opening_balance=Decimal("-500.000"),
        )
        rows = _rows(_read_members(export.build_export_zip(alice, "en"))["accounts.csv"])
        header, data = rows[0], rows[1:]
        ob_idx = header.index("opening_balance")
        assert data[0][ob_idx] == str(acct.opening_balance)  # "-500.000", no quote

    def test_owner_scoped_zip(self, alice, alice_data, bob):
        Account.objects.create(
            owner=bob, name="Bob Secret Account", currency="IRR",
            opening_balance=Decimal("9999.000"),
        )
        blob = export.build_export_zip(alice, "en")
        assert b"Bob Secret Account" not in blob
        assert b"9999" not in blob


@pytest.mark.django_db
class TestExportView:
    def test_requires_auth(self, api_client):
        resp = api_client.get(EXPORT_URL)
        assert resp.status_code in (401, 403)

    def test_authenticated_download(self, api_client, alice, alice_data):
        api_client.force_authenticate(alice)
        resp = api_client.get(EXPORT_URL)
        assert resp.status_code == 200
        assert resp["Content-Type"] == "application/zip"
        assert "attachment" in resp["Content-Disposition"]
        assert ".zip" in resp["Content-Disposition"]
        members = _read_members(resp.content)
        assert set(members) == MEMBERS

    def test_endpoint_owner_scoped(self, api_client, alice, alice_data, bob):
        Account.objects.create(
            owner=bob, name="Bob Secret Account", currency="IRR",
            opening_balance=Decimal("9999.000"),
        )
        api_client.force_authenticate(alice)
        resp = api_client.get(EXPORT_URL)
        assert b"Bob Secret Account" not in resp.content
