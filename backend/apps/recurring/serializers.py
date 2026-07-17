"""Recurring wire contracts (RECUR-01/RECUR-02).

RecurringItemSerializer is the CRUD contract for bills/installments. The
server-managed fields (`next_due_date`, `is_active`) are read-only -- they are
driven by the materialize beat task (06-05), never set by a client. `category`
must be an EXPENSE category (recurring items always generate expense
Transactions, UI-SPEC §4c). Every FK uses OwnedPrimaryKeyRelatedField (Pitfall
2): a cross-owner id 400s as "object does not exist".

OccurrenceSerializer is a READ-ONLY view: occurrences are materialized by the
task, not created via the API, and `status` changes only through the pay
@action -- so status/transaction/period/due_date/expected_amount are all
read-only over the wire (T-06-09).

ConfirmedPaySerializer is a PLAIN serializer (mirrors cheques'
ConfirmedCashSerializer) whose validated_data is handed to pay_occurrence().
Occurrences are expense-only, so -- unlike the cheque payload -- there is NO
income_source field.
"""
from decimal import Decimal

from rest_framework import serializers

from apps.accounting.models import Account, Category
from apps.core.serializer_fields import OwnedPrimaryKeyRelatedField

from .models import Occurrence, RecurringItem


def _validate_expense_category(category):
    """A recurring item / its pay always books an EXPENSE Transaction, so its
    category must be an expense category -- an income category would produce a
    positive-signed ledger row and corrupt income-by-source reports."""
    if category is not None and category.category_type != "expense":
        raise serializers.ValidationError(
            {"category": ["The category must be an expense category."]}
        )


class RecurringItemSerializer(serializers.ModelSerializer):
    linked_account = OwnedPrimaryKeyRelatedField(queryset=Account.objects.all())
    category = OwnedPrimaryKeyRelatedField(queryset=Category.objects.all())

    class Meta:
        model = RecurringItem
        fields = [
            "id",
            "kind",
            "name",
            "amount",
            "currency",
            "linked_account",
            "category",
            "start_date",
            "next_due_date",
            "installment_count",
            "end_date",
            "is_active",
            "owner",
            "created_at",
            "updated_at",
        ]
        # next_due_date + is_active are server-managed by the materialize task.
        read_only_fields = [
            "owner",
            "next_due_date",
            "is_active",
            "created_at",
            "updated_at",
        ]

    def validate(self, attrs):
        category = (
            attrs["category"]
            if "category" in attrs
            else getattr(self.instance, "category", None)
        )
        _validate_expense_category(category)
        return attrs

    def create(self, validated_data):
        # next_due_date is server-managed (read-only over the wire) but the model
        # requires it: a brand-new item's first due date IS its start_date, and
        # the 06-05 materialize task rolls it forward one Jalali month at a time
        # from there. Seed it here so a client never has to supply (or can spoof)
        # the cadence anchor.
        validated_data.setdefault("next_due_date", validated_data["start_date"])
        return super().create(validated_data)


class OccurrenceSerializer(serializers.ModelSerializer):
    """Read-only view of occurrences: they are materialized by the beat task and
    only ever advanced via the pay @action, so every field is read-only."""

    class Meta:
        model = Occurrence
        fields = [
            "id",
            "recurring_item",
            "period",
            "due_date",
            "expected_amount",
            "status",
            "transaction",
            "owner",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class ConfirmedPaySerializer(serializers.Serializer):
    """Confirmed pay payload (D-02) handed to pay_occurrence(). Mirrors cheques'
    ConfirmedCashSerializer's plain-serializer template, minus income_source:
    occurrences are always expenses, so `category` must be an expense category
    and there is no income dimension."""

    account = OwnedPrimaryKeyRelatedField(queryset=Account.objects.all())
    category = OwnedPrimaryKeyRelatedField(queryset=Category.objects.all())
    # min_value as Decimal avoids float contamination (Pitfall 1).
    amount = serializers.DecimalField(
        max_digits=20, decimal_places=3, min_value=Decimal("0.001")
    )
    date = serializers.DateField()  # Gregorian ISO -- never JalaliDateField
    note = serializers.CharField(
        max_length=500, required=False, allow_blank=True, default=""
    )

    def validate(self, attrs):
        _validate_expense_category(attrs.get("category"))
        # CR-02: the chosen account MUST be in the occurrence's (item's)
        # currency. A Transaction is denominated by its account (no own currency
        # field), so paying e.g. a USD installment from an IRR account would book
        # the magnitude as IRR and silently corrupt the balance. The viewset
        # supplies the item currency via context.
        account = attrs["account"]
        currency = self.context.get("currency")
        if currency is not None and account.currency != currency:
            raise serializers.ValidationError(
                {"account": ["The account currency must match the item currency."]}
            )
        return attrs
