from decimal import Decimal

from django.db.models import DecimalField, Sum, Value
from django.db.models.functions import Coalesce
from rest_framework import serializers

from apps.core.serializer_fields import OwnedPrimaryKeyRelatedField
from apps.documents.serializers import AttachmentSummarySerializer

from .models import Account, Category, IncomeSource, Transaction


class AccountSerializer(serializers.ModelSerializer):
    # D-02: opening_balance + SUM(transactions.amount). Computed in the DB
    # (never in JavaScript) — AccountViewSet.get_queryset annotates txn_sum;
    # get_current_balance falls back to an aggregate for non-annotated
    # instances (create/update responses).
    current_balance = serializers.SerializerMethodField()

    class Meta:
        model = Account
        fields = ["id", "name", "currency", "opening_balance", "current_balance", "is_archived", "owner", "created_at", "updated_at"]
        read_only_fields = ["owner", "created_at", "updated_at"]

    def get_current_balance(self, obj) -> str:
        txn_sum = getattr(obj, "txn_sum", None)
        if txn_sum is None:  # create/update responses serialize a non-annotated instance
            txn_sum = obj.transactions.aggregate(
                s=Coalesce(
                    Sum("amount"),
                    Value(Decimal("0")),
                    output_field=DecimalField(max_digits=20, decimal_places=3),
                )
            )["s"]
        # Decimal + Decimal only — no float ever touches money.
        return str(obj.opening_balance + txn_sum)

    def update(self, instance, validated_data):
        # D-01: opening_balance is immutable after creation. Silently dropped
        # (not rejected with 400) rather than raising, since the frontend
        # renders it disabled/read-only in edit mode (03-UI-SPEC.md) -- this is
        # defense-in-depth against any client that resends the unchanged value.
        validated_data.pop("opening_balance", None)
        return super().update(instance, validated_data)


class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ["id", "name", "category_type", "owner", "created_at", "updated_at"]
        read_only_fields = ["owner", "created_at", "updated_at"]

    def update(self, instance, validated_data):
        # Mirrors AccountSerializer's opening_balance defense-in-depth:
        # category_type isn't meant to change post-creation (the frontend's
        # edit form only ever sends {id, name}), so a direct PATCH resending
        # or flipping category_type is silently ignored rather than allowed
        # to reclassify a category transactions may already reference.
        validated_data.pop("category_type", None)
        return super().update(instance, validated_data)


class IncomeSourceSerializer(serializers.ModelSerializer):
    class Meta:
        model = IncomeSource
        fields = ["id", "name", "is_archived", "owner", "created_at", "updated_at"]
        read_only_fields = ["owner", "created_at", "updated_at"]


class TransactionSerializer(serializers.ModelSerializer):
    """Expense/income wire contract (TXN-01/TXN-02).

    Sign convention (D-01/Pitfall 5): the wire input `amount` is a POSITIVE
    decimal string; this serializer applies the sign from `kind` before save
    (expense -> negative, income -> positive) and responses return the stored
    SIGNED value. Transfers never pass through here -- kind="transfer" is
    rejected with code `use_transfer_endpoint` (Pitfall 3); pair mutations go
    through /api/transfers/ only.

    Every FK uses OwnedPrimaryKeyRelatedField (Pitfall 2): a cross-owner ID
    400s as "object does not exist", indistinguishable from a nonexistent ID.
    """

    account = OwnedPrimaryKeyRelatedField(queryset=Account.objects.all())
    category = OwnedPrimaryKeyRelatedField(
        queryset=Category.objects.all(), required=False, allow_null=True
    )
    income_source = OwnedPrimaryKeyRelatedField(
        queryset=IncomeSource.objects.all(), required=False, allow_null=True
    )
    # Populated by TransactionViewSet's scalar-subquery annotation; None for
    # non-transfers and for instances serialized outside the list queryset
    # (e.g. create/update responses).
    transfer_peer_account_name = serializers.CharField(read_only=True, default=None)
    # D-09: lightweight prefetched attachment summary for the list-row indicator
    # (TransactionViewSet prefetches "attachments" so this is N+1-free).
    attachments = AttachmentSummarySerializer(many=True, read_only=True)

    class Meta:
        model = Transaction
        fields = [
            "id",
            "kind",
            "account",
            "category",
            "income_source",
            "amount",
            "date",
            "note",
            "transfer_group",
            "transfer_peer_account_name",
            "attachments",
            "owner",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "owner",
            "transfer_group",
            "transfer_peer_account_name",
            "created_at",
            "updated_at",
        ]

    def validate(self, attrs):
        # On partial update, fall back to instance values so cross-field rules
        # always see the effective post-save state. `kind` is immutable (popped
        # in update()), so the effective kind on update is always the stored one.
        instance = self.instance
        if instance is not None:
            kind = instance.kind
        else:
            kind = attrs.get("kind")

        def effective(field):
            if field in attrs:
                return attrs[field]
            return getattr(instance, field, None)

        category = effective("category")
        income_source = effective("income_source")
        account = effective("account")

        # (a) Transfers are pair-managed via /api/transfers/ only (Pitfall 3).
        if kind == "transfer":
            raise serializers.ValidationError(
                {"kind": ["use_transfer_endpoint"]}, code="use_transfer_endpoint"
            )

        # (b)/(c) kind-specific required fields and category_type match.
        if kind == "expense":
            if category is None or category.category_type != "expense":
                raise serializers.ValidationError(
                    {"category": ["An expense requires an expense category."]}
                )
            if income_source is not None:
                raise serializers.ValidationError(
                    {"income_source": ["An expense cannot have an income source."]}
                )
        elif kind == "income":
            if category is None or category.category_type != "income":
                raise serializers.ValidationError(
                    {"category": ["An income requires an income category."]}
                )
            if income_source is None:  # D-04: both dimensions required
                raise serializers.ValidationError(
                    {"income_source": ["An income requires an income source."]}
                )

        # (d) Wire amount is positive; storage sign derives from kind alone.
        if "amount" in attrs:
            if attrs["amount"] <= 0:
                raise serializers.ValidationError(
                    {"amount": ["Amount must be greater than zero."]}
                )
            attrs["amount"] = -attrs["amount"] if kind == "expense" else attrs["amount"]

        # (e) Archived entities are hidden from NEW rows only -- existing rows
        # referencing them stay valid and editable (D-05/A3). Category has no
        # is_archived field today; getattr keeps this future-proof.
        if instance is None:
            for field, obj in (
                ("account", account),
                ("category", category),
                ("income_source", income_source),
            ):
                if obj is not None and getattr(obj, "is_archived", False):
                    raise serializers.ValidationError(
                        {field: [f"Cannot use an archived {field.replace('_', ' ')}."]}
                    )

        return attrs

    def update(self, instance, validated_data):
        # Mirrors AccountSerializer's opening_balance defense-in-depth: `kind`
        # is immutable after creation (it determines sign and reporting
        # classification), so a PATCH resending or flipping it is silently
        # ignored rather than allowed to reclassify a stored row.
        validated_data.pop("kind", None)
        return super().update(instance, validated_data)


class TransferSerializer(serializers.Serializer):
    """Transfer intent wire contract (TXN-03/D-01) -- a PLAIN serializer, not
    a ModelSerializer: a transfer is not itself a model, it is validated input
    handed to apps/accounting/services.py which writes the atomic pair.

    Same-currency-only this phase (04-UI-SPEC.md §2e; cross-currency is
    Phase 10's exchange-rate infrastructure) -- rejected with the contracted
    field-keyed code "currency_mismatch"; from == to rejects "same_account".
    Both account fields use OwnedPrimaryKeyRelatedField (Pitfall 2): a
    cross-owner id 400s as "object does not exist".

    Archived accounts are rejected on CREATE only (mirrors 04-03's D-05/A3
    rule): pair-PATCH must remain able to resubmit an account that was
    archived after the transfer was recorded (04-UI-SPEC.md §2e edit
    behavior). The viewset signals updates via context["is_update"].
    """

    from_account = OwnedPrimaryKeyRelatedField(queryset=Account.objects.all())
    to_account = OwnedPrimaryKeyRelatedField(queryset=Account.objects.all())
    # min_value as Decimal avoids float contamination (PITFALLS.md Pitfall 1).
    amount = serializers.DecimalField(
        max_digits=20, decimal_places=3, min_value=Decimal("0.001")
    )
    date = serializers.DateField()
    note = serializers.CharField(
        max_length=500, required=False, allow_blank=True, default=""
    )

    def validate(self, attrs):
        if attrs["from_account"] == attrs["to_account"]:
            raise serializers.ValidationError(
                {"to_account": ["same_account"]}, code="same_account"
            )
        if attrs["from_account"].currency != attrs["to_account"].currency:
            raise serializers.ValidationError(
                {"to_account": ["currency_mismatch"]}, code="currency_mismatch"
            )
        if not self.context.get("is_update"):
            for field in ("from_account", "to_account"):
                if attrs[field].is_archived:
                    raise serializers.ValidationError(
                        {field: ["Cannot use an archived account."]}
                    )
        return attrs
