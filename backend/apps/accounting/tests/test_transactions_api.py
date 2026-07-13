"""Integration tests for /api/transactions/ (TransactionViewSet), covering
TXN-01/TXN-02: expense creation with signed storage (positive wire input stored
negative -- D-01/Pitfall 5), income creation requiring BOTH an income category
and an income source (D-04), kind/category_type match validation, archived-
entity rejection on create (D-05/A3), mass-assignment defenses (owner,
transfer_group), the transfer-leg mutation guard (Pitfall 3), and stable
newest-first list ordering.

Uses the shared api_client/alice/bob fixtures from conftest.py plus local
model-creation fixtures, per test_accounts_api.py's fixture-based style.
Money assertions use exact 3-place strings (e.g. "-100.500") -- the wire
contract is Decimal-as-string end to end.
"""
import uuid
from decimal import Decimal

import pytest

from apps.accounting.models import Account, Category, IncomeSource, Transaction

LIST_URL = "/api/transactions/"


def detail_url(pk):
    return f"/api/transactions/{pk}/"


@pytest.fixture
def checking(alice):
    return Account.objects.create(
        owner=alice, name="Checking", currency="USD", opening_balance="0"
    )


@pytest.fixture
def groceries(alice):
    return Category.objects.create(owner=alice, name="Groceries", category_type="expense")


@pytest.fixture
def salary(alice):
    return Category.objects.create(owner=alice, name="Salary", category_type="income")


@pytest.fixture
def acme(alice):
    return IncomeSource.objects.create(owner=alice, name="Acme Corp")


@pytest.mark.django_db
class TestTransactionsApi:
    def test_create_expense(self, api_client, alice, checking, groceries):
        api_client.force_authenticate(alice)
        resp = api_client.post(
            LIST_URL,
            {
                "kind": "expense",
                "account": checking.id,
                "category": groceries.id,
                "amount": "100.5",
                "date": "2026-07-13",
            },
            format="json",
        )
        assert resp.status_code == 201, resp.data
        # Positive wire input stored/returned NEGATIVE with 3 decimal places (D-01).
        assert resp.data["amount"] == "-100.500"
        row = Transaction.objects.get(pk=resp.data["id"])
        assert row.amount == Decimal("-100.500")
        assert row.kind == "expense"
        assert row.owner == alice

    def test_create_income(self, api_client, alice, checking, salary, acme):
        api_client.force_authenticate(alice)
        resp = api_client.post(
            LIST_URL,
            {
                "kind": "income",
                "account": checking.id,
                "category": salary.id,
                "income_source": acme.id,
                "amount": "250",
                "date": "2026-07-13",
            },
            format="json",
        )
        assert resp.status_code == 201, resp.data
        assert resp.data["amount"] == "250.000"  # income stays positive
        assert resp.data["income_source"] == acme.id

    def test_expense_rejects_income_category(self, api_client, alice, checking, salary):
        api_client.force_authenticate(alice)
        resp = api_client.post(
            LIST_URL,
            {
                "kind": "expense",
                "account": checking.id,
                "category": salary.id,  # category_type == "income" -- mismatch
                "amount": "10",
                "date": "2026-07-13",
            },
            format="json",
        )
        assert resp.status_code == 400

    def test_income_rejects_expense_category(self, api_client, alice, checking, groceries, acme):
        api_client.force_authenticate(alice)
        resp = api_client.post(
            LIST_URL,
            {
                "kind": "income",
                "account": checking.id,
                "category": groceries.id,  # category_type == "expense" -- mismatch
                "income_source": acme.id,
                "amount": "10",
                "date": "2026-07-13",
            },
            format="json",
        )
        assert resp.status_code == 400

    def test_income_requires_income_source(self, api_client, alice, checking, salary):
        api_client.force_authenticate(alice)
        resp = api_client.post(
            LIST_URL,
            {
                "kind": "income",
                "account": checking.id,
                "category": salary.id,
                "amount": "250",
                "date": "2026-07-13",
            },
            format="json",
        )
        assert resp.status_code == 400  # D-04: income_source is required

    def test_expense_rejects_income_source(self, api_client, alice, checking, groceries, acme):
        api_client.force_authenticate(alice)
        resp = api_client.post(
            LIST_URL,
            {
                "kind": "expense",
                "account": checking.id,
                "category": groceries.id,
                "income_source": acme.id,  # expenses have no "from whom"
                "amount": "10",
                "date": "2026-07-13",
            },
            format="json",
        )
        assert resp.status_code == 400

    def test_amount_must_be_positive_on_wire(self, api_client, alice, checking, groceries):
        api_client.force_authenticate(alice)
        for bad_amount in ("0", "-5"):
            resp = api_client.post(
                LIST_URL,
                {
                    "kind": "expense",
                    "account": checking.id,
                    "category": groceries.id,
                    "amount": bad_amount,
                    "date": "2026-07-13",
                },
                format="json",
            )
            assert resp.status_code == 400, f"amount={bad_amount!r} should be rejected"

    def test_kind_transfer_rejected_on_this_endpoint(self, api_client, alice, checking):
        api_client.force_authenticate(alice)
        resp = api_client.post(
            LIST_URL,
            {
                "kind": "transfer",
                "account": checking.id,
                "amount": "50",
                "date": "2026-07-13",
            },
            format="json",
        )
        assert resp.status_code == 400
        assert "use_transfer_endpoint" in str(resp.data)

    def test_archived_account_rejected_on_create(self, api_client, alice, groceries):
        api_client.force_authenticate(alice)
        archived = Account.objects.create(
            owner=alice, name="Old", currency="USD", opening_balance="0", is_archived=True
        )
        resp = api_client.post(
            LIST_URL,
            {
                "kind": "expense",
                "account": archived.id,
                "category": groceries.id,
                "amount": "10",
                "date": "2026-07-13",
            },
            format="json",
        )
        assert resp.status_code == 400

    # NOTE: no archived-category test exists because Category has no is_archived
    # field (Phase 3 gave categories hard-delete, not the archive pattern) -- the
    # serializer still guards via getattr(category, "is_archived", False) so the
    # check activates automatically if a later phase adds category archiving.

    def test_archived_income_source_rejected_on_create(self, api_client, alice, checking, salary):
        api_client.force_authenticate(alice)
        archived = IncomeSource.objects.create(owner=alice, name="Ex-Employer", is_archived=True)
        resp = api_client.post(
            LIST_URL,
            {
                "kind": "income",
                "account": checking.id,
                "category": salary.id,
                "income_source": archived.id,
                "amount": "10",
                "date": "2026-07-13",
            },
            format="json",
        )
        assert resp.status_code == 400

    def test_update_recomputes_sign(self, api_client, alice, checking, groceries):
        api_client.force_authenticate(alice)
        row = Transaction.objects.create(
            owner=alice,
            kind="expense",
            account=checking,
            category=groceries,
            amount=Decimal("-100.500"),
            date="2026-07-13",
        )
        resp = api_client.patch(detail_url(row.id), {"amount": "75"}, format="json")
        assert resp.status_code == 200, resp.data
        assert resp.data["amount"] == "-75.000"  # positive wire input re-signed from kind
        row.refresh_from_db()
        assert row.amount == Decimal("-75.000")

    def test_transfer_leg_mutation_rejected(self, api_client, alice, checking):
        api_client.force_authenticate(alice)
        savings = Account.objects.create(
            owner=alice, name="Savings", currency="USD", opening_balance="0"
        )
        group = uuid.uuid4()
        out_leg = Transaction.objects.create(
            owner=alice,
            kind="transfer",
            account=checking,
            amount=Decimal("-50.000"),
            date="2026-07-13",
            transfer_group=group,
        )
        in_leg = Transaction.objects.create(
            owner=alice,
            kind="transfer",
            account=savings,
            amount=Decimal("50.000"),
            date="2026-07-13",
            transfer_group=group,
        )
        for leg in (out_leg, in_leg):
            resp = api_client.patch(detail_url(leg.id), {"note": "hijack"}, format="json")
            assert resp.status_code == 400
            assert "use_transfer_endpoint" in str(resp.data)

            resp = api_client.delete(detail_url(leg.id))
            assert resp.status_code == 400
            assert "use_transfer_endpoint" in str(resp.data)
        # Money conservation intact: both legs still present and unchanged.
        assert Transaction.objects.filter(transfer_group=group).count() == 2

    def test_owner_read_only(self, api_client, alice, bob, checking, groceries):
        api_client.force_authenticate(alice)
        resp = api_client.post(
            LIST_URL,
            {
                "kind": "expense",
                "account": checking.id,
                "category": groceries.id,
                "amount": "10",
                "date": "2026-07-13",
                "owner": bob.id,  # mass-assignment attempt -- must be ignored
            },
            format="json",
        )
        assert resp.status_code == 201
        assert resp.data["owner"] == alice.id

    def test_transfer_group_read_only(self, api_client, alice, checking, groceries):
        api_client.force_authenticate(alice)
        resp = api_client.post(
            LIST_URL,
            {
                "kind": "expense",
                "account": checking.id,
                "category": groceries.id,
                "amount": "10",
                "date": "2026-07-13",
                "transfer_group": str(uuid.uuid4()),  # must be ignored (pair id is server-owned)
            },
            format="json",
        )
        assert resp.status_code == 201
        assert resp.data["transfer_group"] is None

    def test_list_ordering(self, api_client, alice, checking, groceries):
        api_client.force_authenticate(alice)
        older = Transaction.objects.create(
            owner=alice, kind="expense", account=checking, category=groceries,
            amount=Decimal("-10.000"), date="2026-07-01",
        )
        newer_first_id = Transaction.objects.create(
            owner=alice, kind="expense", account=checking, category=groceries,
            amount=Decimal("-20.000"), date="2026-07-13",
        )
        newer_second_id = Transaction.objects.create(
            owner=alice, kind="expense", account=checking, category=groceries,
            amount=Decimal("-30.000"), date="2026-07-13",
        )
        resp = api_client.get(LIST_URL)
        assert resp.status_code == 200
        ids = [row["id"] for row in resp.data["results"]]
        # Newest date first; same-date rows tiebreak by id descending.
        assert ids == [newer_second_id.id, newer_first_id.id, older.id]
