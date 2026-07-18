"""Cheque wire contracts (CHEQ-01/02/03).

ChequeSerializer is the CRUD contract for pending cheques. `status` and
`transaction` are READ-ONLY -- this is what keeps the model's
`FSMField(protected=True)` honest across the wire (T-06-03): no client can PATCH
a cheque into a new state; transitions happen only via the @action endpoints.
Every FK uses OwnedPrimaryKeyRelatedField (Pitfall 2): a cross-owner id 400s as
"object does not exist".

ConfirmedCashSerializer is a PLAIN serializer (mirrors accounting's
TransferSerializer) whose validated_data is handed to cash_cheque(). Dates are
plain `serializers.DateField()` (Gregorian ISO on the wire -- the frontend
converts Jalali picker values before submit; NOT JalaliDateField).
"""
from decimal import Decimal

from rest_framework import serializers

from apps.accounting.models import Account, Category, IncomeSource
from apps.core.serializer_fields import OwnedPrimaryKeyRelatedField
from apps.documents.serializers import AttachmentSummarySerializer

from .models import Cheque


class ChequeSerializer(serializers.ModelSerializer):
    linked_account = OwnedPrimaryKeyRelatedField(
        queryset=Account.objects.all(), required=False, allow_null=True
    )
    # Explicit read-only status keeps protected=True honest over the wire.
    status = serializers.CharField(read_only=True)
    # D-09: lightweight prefetched attachment summary for the list-row indicator
    # (ChequeViewSet prefetches "attachments" so this is N+1-free).
    attachments = AttachmentSummarySerializer(many=True, read_only=True)

    class Meta:
        model = Cheque
        fields = [
            "id",
            "direction",
            "counterparty",
            "amount",
            "currency",
            "due_date",
            "linked_account",
            "cheque_number",
            "bank_name",
            "note",
            "status",
            "resolved_on",
            "transaction",
            "attachments",
            "owner",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "owner",
            "status",
            # D-04: server-set on the pending->terminal transition; never a
            # client-writable field (T-10-clientwrite) -- exposed read-only for
            # the export column only.
            "resolved_on",
            "transaction",
            "created_at",
            "updated_at",
        ]

    def validate(self, attrs):
        # An issued cheque draws on one of the user's own accounts, so
        # linked_account is required; a received cheque may have no linked
        # account (it clears into an account chosen at cash time).
        instance = self.instance
        direction = attrs.get("direction") or getattr(instance, "direction", None)
        linked_account = (
            attrs["linked_account"]
            if "linked_account" in attrs
            else getattr(instance, "linked_account", None)
        )
        if direction == "issued" and linked_account is None:
            raise serializers.ValidationError(
                {"linked_account": ["An issued cheque requires a linked account."]}
            )
        # CR-02: a Transaction is denominated by its account's currency (it has
        # no own currency field), so a cheque linked to a mismatched-currency
        # account would, on cash, book the cheque's magnitude in the WRONG
        # currency and silently corrupt that account's balance. Reject the
        # mismatch at CREATE time so an issued cheque can never be linked to an
        # off-currency account. (Received cheques usually have no link at create;
        # if one is provided it must still match.)
        currency = attrs.get("currency") or getattr(instance, "currency", None)
        if linked_account is not None and linked_account.currency != currency:
            raise serializers.ValidationError(
                {"linked_account": ["The account currency must match the cheque currency."]}
            )
        return attrs


class ConfirmedCashSerializer(serializers.Serializer):
    """Confirmed mark-cashed payload (D-02) handed to cash_cheque(). Mirrors
    TransferSerializer's plain-serializer template. The viewset supplies the
    cheque's `direction` in context so income_source can be required for a
    received cheque and forbidden for an issued one (Pitfall 3: an income
    Transaction needs a non-null income_source or income-by-source reports
    break; the service bypasses TransactionSerializer's own check)."""

    account = OwnedPrimaryKeyRelatedField(queryset=Account.objects.all())
    category = OwnedPrimaryKeyRelatedField(queryset=Category.objects.all())
    income_source = OwnedPrimaryKeyRelatedField(
        queryset=IncomeSource.objects.all(), required=False, allow_null=True
    )
    # min_value as Decimal avoids float contamination (Pitfall 1).
    amount = serializers.DecimalField(
        max_digits=20, decimal_places=3, min_value=Decimal("0.001")
    )
    date = serializers.DateField()  # Gregorian ISO -- never JalaliDateField
    note = serializers.CharField(
        max_length=500, required=False, allow_blank=True, default=""
    )

    def validate(self, attrs):
        # CR-02: the chosen account MUST be in the cheque's currency. A
        # Transaction is denominated by its account (no own currency field), so
        # cashing e.g. a USD cheque into an IRR account would book the magnitude
        # as IRR and silently corrupt the balance. The viewset supplies the
        # cheque's currency via context (mirroring the `direction` wiring).
        account = attrs["account"]
        currency = self.context.get("currency")
        if currency is not None and account.currency != currency:
            raise serializers.ValidationError(
                {"account": ["The account currency must match the cheque currency."]}
            )
        direction = self.context.get("direction")
        income_source = attrs.get("income_source")
        if direction == "received" and income_source is None:
            raise serializers.ValidationError(
                {"income_source": ["A received cheque requires an income source."]}
            )
        if direction == "issued" and income_source is not None:
            raise serializers.ValidationError(
                {"income_source": ["An issued cheque cannot have an income source."]}
            )
        return attrs
