"""EXPORT-01 — the synchronous, owner-scoped CSV export (D-08).

`build_export_zip(user, locale)` builds an in-memory ZIP (io.BytesIO +
zipfile.ZIP_DEFLATED) of EXACTLY four per-entity CSVs — accounts / transactions /
cheques / assets — each encoded `utf-8-sig` so the UTF-8 BOM makes Persian render
in Excel (RESEARCH §CSV/ZIP Export). The load-bearing controls (threat_model):

- OWNER SCOPING: every entity is read via `.for_user(user)` — the ZIP holds ONLY
  the requesting user's rows. A cross-tenant leak here is a data-exfil bug
  (Pitfall 7); this is the phase's second-highest-risk surface.
- NO PATH TRAVERSAL (V12): the four archive member names are HARDCODED module
  constants, never derived from any user input.
- DUAL DATES: every dated row carries BOTH a Gregorian ISO column and a Jalali
  column via the sanctioned boundary util `gregorian_to_jalali_str` (Pitfall 4 —
  jdatetime only at the display boundary, never stored/computed with).
- RAW MONEY: money is exported as raw `str(Decimal)` (no thousands separators, no
  currency symbol) so a re-import round-trips exactly — never a formatted string,
  never float (CLAUDE.md/Pitfall 1). Derived asset values go through `money_str`
  (the same plain-decimal discipline, degrade-to-blank on an unpriced read).
- LOCALIZED HEADERS: header row per `user.settings.locale` (en/fa); the Persian
  strings preserve ZWNJ (‌).

Async/queued export is explicitly deferred (D-08) — synchronous is correct for a
single user's modest data (an in-memory BytesIO is fine).
"""
import csv
import io
import zipfile
from decimal import Decimal

from django.db.models import Sum

from apps.accounting.models import Account, Transaction
from apps.assets.models import Asset
from apps.assets.valuation import money_str, pivot_irr_to, value_irr
from apps.cheques.models import Cheque
from apps.core.dates import gregorian_to_jalali_str

# HARDCODED archive member names (V12 path-traversal control) — never user input.
ACCOUNTS_CSV = "accounts.csv"
TRANSACTIONS_CSV = "transactions.csv"
CHEQUES_CSV = "cheques.csv"
ASSETS_CSV = "assets.csv"

# Per-locale header rows. Persian strings preserve the ZWNJ (‌) so compound
# words (بایگانی‌شده / تمام‌شده) render correctly. Both locales carry BOTH a
# Gregorian and a Jalali column for every dated field.
HEADERS = {
    "en": {
        "accounts": [
            "name", "currency", "opening_balance", "current_balance",
            "is_archived", "created_gregorian", "created_jalali",
        ],
        "transactions": [
            "date_gregorian", "date_jalali", "kind", "account", "category",
            "income_source", "amount", "note",
        ],
        "cheques": [
            "direction", "counterparty", "amount", "currency",
            "due_date_gregorian", "due_date_jalali", "status",
            "resolved_on_gregorian", "resolved_on_jalali",
            "bank_name", "cheque_number",
        ],
        "assets": [
            "kind", "name", "symbol", "quantity", "value_irr", "value",
            "cost_basis", "cost_currency",
        ],
    },
    "fa": {
        "accounts": [
            "نام", "ارز", "مانده اولیه", "مانده فعلی", "بایگانی‌شده",
            "تاریخ ایجاد (میلادی)", "تاریخ ایجاد (شمسی)",
        ],
        "transactions": [
            "تاریخ (میلادی)", "تاریخ (شمسی)", "نوع", "حساب", "دسته",
            "منبع درآمد", "مبلغ", "یادداشت",
        ],
        "cheques": [
            "جهت", "طرف حساب", "مبلغ", "ارز", "سررسید (میلادی)",
            "سررسید (شمسی)", "وضعیت", "تسویه (میلادی)", "تسویه (شمسی)",
            "بانک", "شماره چک",
        ],
        "assets": [
            "نوع", "نام", "نماد", "مقدار", "ارزش (ریال)", "ارزش",
            "بهای تمام‌شده", "ارز بها",
        ],
    },
}


def _csv_safe(v):
    """WR-04: neutralize CSV formula/injection for a free-text cell. A value whose
    first character is a formula trigger (``= + - @`` or a leading tab/CR) is
    executed as a formula when the exported CSV is opened in Excel/LibreOffice
    (e.g. ``=HYPERLINK(...)`` or ``=cmd|'/c calc'!A1``). Prefix a single quote so
    the cell renders as literal text (OWASP CSV-injection guidance).

    Applied ONLY to free-text columns. Raw-Decimal money columns are NOT passed
    through here: they must round-trip exactly on re-import, and a leading ``-``
    there is a numeric sign Excel reads as a number, not a formula."""
    s = "" if v is None else str(v)
    if s[:1] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + s
    return s


def _csv_bytes(header, rows):
    """Serialize (header + rows) as a `utf-8-sig` CSV byte string — the BOM makes
    Persian render in Excel. Member content only; the caller names the member."""
    sio = io.StringIO()
    writer = csv.writer(sio)
    writer.writerow(header)
    for row in rows:
        writer.writerow(row)
    return sio.getvalue().encode("utf-8-sig")


def _account_rows(user):
    rows = []
    for a in Account.objects.for_user(user):
        txn_sum = Transaction.objects.for_user(user).filter(account=a).aggregate(
            s=Sum("amount")
        )["s"] or Decimal("0")
        current = a.opening_balance + txn_sum  # Decimal-only (Pitfall 1)
        created = a.created_at.date()
        rows.append([
            _csv_safe(a.name),  # free text -> sanitize (WR-04)
            a.currency,
            str(a.opening_balance),
            str(current),
            a.is_archived,
            created.isoformat(),
            gregorian_to_jalali_str(created),
        ])
    return rows


def _transaction_rows(user):
    rows = []
    qs = Transaction.objects.for_user(user).select_related(
        "account", "category", "income_source"
    )
    for t in qs:
        rows.append([
            t.date.isoformat(),
            gregorian_to_jalali_str(t.date),
            t.kind,
            _csv_safe(t.account.name),  # free text -> sanitize (WR-04)
            _csv_safe(t.category.name) if t.category_id else "",
            _csv_safe(t.income_source.name) if t.income_source_id else "",
            str(t.amount),
            _csv_safe(t.note),
        ])
    return rows


def _cheque_rows(user):
    rows = []
    for c in Cheque.objects.for_user(user):
        rows.append([
            c.direction,
            _csv_safe(c.counterparty),  # free text -> sanitize (WR-04)
            str(c.amount),
            c.currency,
            c.due_date.isoformat(),
            gregorian_to_jalali_str(c.due_date),
            c.status,
            c.resolved_on.isoformat() if c.resolved_on else "",
            gregorian_to_jalali_str(c.resolved_on) if c.resolved_on else "",
            _csv_safe(c.bank_name),
            _csv_safe(c.cheque_number),
        ])
    return rows


def _asset_rows(user, default_currency):
    rows = []
    for a in Asset.objects.for_user(user).prefetch_related("valuations"):
        v_irr = value_irr(a)  # Decimal or None (degrade — never raises)
        v_default = pivot_irr_to(v_irr, default_currency)
        rows.append([
            a.kind,
            _csv_safe(a.name),  # free text -> sanitize (WR-04)
            _csv_safe(a.symbol),
            str(a.quantity) if a.quantity is not None else "",
            money_str(v_irr) or "",
            money_str(v_default) or "",
            str(a.cost_basis) if a.cost_basis is not None else "",
            a.cost_currency,
        ])
    return rows


def build_export_zip(user, locale="en"):
    """Build an in-memory ZIP (bytes) of the four owner-scoped CSVs for `user`.

    `locale` selects the header language (unknown -> "en"). Every entity is
    `.for_user(user)`-scoped; member names are the hardcoded constants above.
    """
    if locale not in HEADERS:
        locale = "en"
    h = HEADERS[locale]
    default_currency = getattr(
        getattr(user, "settings", None), "default_currency", "IRR"
    )

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr(ACCOUNTS_CSV, _csv_bytes(h["accounts"], _account_rows(user)))
        zf.writestr(
            TRANSACTIONS_CSV, _csv_bytes(h["transactions"], _transaction_rows(user))
        )
        zf.writestr(CHEQUES_CSV, _csv_bytes(h["cheques"], _cheque_rows(user)))
        zf.writestr(
            ASSETS_CSV, _csv_bytes(h["assets"], _asset_rows(user, default_currency))
        )
    return buf.getvalue()
