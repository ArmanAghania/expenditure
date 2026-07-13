from django.db import models

from apps.core.models import OwnedModel
from apps.users.models import CURRENCY_CHOICES

CATEGORY_TYPE_CHOICES = [
    ("expense", "Expense"),
    ("income", "Income"),
]

TRANSACTION_KIND_CHOICES = [
    ("expense", "Expense"),
    ("income", "Income"),
    ("transfer", "Transfer"),
]


class Account(OwnedModel):
    """A bank/cash/other holding container. `opening_balance` is set at creation
    and is never edited afterward (D-01) -- Phase 4 will define "current balance"
    as opening_balance + sum(transactions) on top of this same stored field,
    with no migration required. `currency` reuses Phase 2's curated 4-option
    CURRENCY_CHOICES verbatim (D-02) -- XAU/gold is a deliberate allowed value
    even though unusual for a spendable account; do not remove it."""

    name = models.CharField(max_length=100)
    currency = models.CharField(max_length=10, choices=CURRENCY_CHOICES)
    # max_digits=20/decimal_places=3 is the storage precision ceiling across all
    # 4 currencies (IRR needs 0 places, USD/EUR need 2, XAU needs 3 per
    # 03-UI-SPEC.md's display table) -- never FloatField (PITFALLS.md Pitfall 1).
    # Display-layer rounding to each currency's own decimal-place count happens
    # in formatMoney(), not here.
    opening_balance = models.DecimalField(max_digits=20, decimal_places=3)
    is_archived = models.BooleanField(default=False)

    class Meta:
        ordering = ["name"]  # closes Phase 1's deferred UnorderedObjectListWarning item

    def __str__(self):
        return self.name


class IncomeSource(OwnedModel):
    """A named payer of income ("from whom" -- e.g. an employer or client).
    Deliberately its own model, NOT a repurposing of the income-Category list
    (D-03): an income Transaction carries both an income Category ("what kind")
    and an IncomeSource ("from whom") as independent dimensions. Minimal
    name-only shape matching Category's minimalism. Supports the same archive
    pattern as Account/Category (D-05): `is_archived` hides it from pickers for
    new transactions, but historical rows referencing it stay fully intact and
    reportable -- reversible, never a deletion."""

    name = models.CharField(max_length=100)
    is_archived = models.BooleanField(default=False)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class Category(OwnedModel):
    """Flat (no hierarchy, per D-03/REFINE-01) named grouping, split into
    expense and income lists via `category_type` rather than two separate
    models/tables -- one CRUD surface, filtered by `category_type` query param
    at the API layer (see viewsets.py), avoids duplicating near-identical
    model/serializer/viewset code for two lists that differ only by a label."""

    name = models.CharField(max_length=100)
    category_type = models.CharField(max_length=10, choices=CATEGORY_TYPE_CHOICES)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class Transaction(OwnedModel):
    """Signed-amount ledger row for all three kinds (expense/income/transfer).

    Storage convention (D-01): amount < 0 for expense and transfer-out,
    amount > 0 for income and transfer-in. A transfer between two of the
    user's own accounts is an atomic PAIR of rows (one negative on the source
    account, one positive on the destination) linked by a shared
    `transfer_group` UUID -- the `kind` discriminator excludes transfers from
    category-spend/income-by-source reporting while they still affect balances.

    Balance convention (D-02, computed in a later plan): an account's current
    balance is opening_balance + SUM(transactions.amount) -- the sign
    convention means one SUM, no CASE logic anywhere."""

    kind = models.CharField(max_length=10, choices=TRANSACTION_KIND_CHOICES)
    account = models.ForeignKey(
        "accounting.Account", on_delete=models.PROTECT, related_name="transactions"
    )
    category = models.ForeignKey(  # null for transfers only (D-01/D-04)
        "accounting.Category",
        on_delete=models.PROTECT,
        related_name="transactions",
        null=True,
        blank=True,
    )
    income_source = models.ForeignKey(  # non-null iff kind == "income" (D-04)
        "accounting.IncomeSource",
        on_delete=models.PROTECT,
        related_name="transactions",
        null=True,
        blank=True,
    )
    # Same precision ceiling as Account.opening_balance -- never FloatField.
    amount = models.DecimalField(max_digits=20, decimal_places=3)
    date = models.DateField(db_index=True)  # Gregorian calendar day, never DateTimeField
    note = models.CharField(max_length=500, blank=True, default="")
    # Shared pair identifier for transfers; NULL for income/expense.
    transfer_group = models.UUIDField(null=True, blank=True, db_index=True)

    class Meta:
        ordering = ["-date", "-id"]  # newest first; -id tiebreak keeps pagination stable
        indexes = [
            models.Index(fields=["owner", "date"]),
            models.Index(fields=["owner", "kind"]),
        ]
        constraints = [
            # transfer rows must have a pair id; non-transfers must not
            models.CheckConstraint(
                condition=(
                    models.Q(kind="transfer", transfer_group__isnull=False)
                    | (~models.Q(kind="transfer") & models.Q(transfer_group__isnull=True))
                ),
                name="transfer_group_iff_transfer",
            ),
            models.CheckConstraint(condition=~models.Q(amount=0), name="amount_nonzero"),
        ]

    def __str__(self):
        return f"{self.kind} {self.amount} on {self.date}"
