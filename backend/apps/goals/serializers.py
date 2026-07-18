"""Goals HTTP contract (GOAL-01/GOAL-02).

The M2M `accounts`/`assets` are the top threat surface this phase (cross-tenant
link, T-11-tenant): they use `OwnedPrimaryKeyRelatedField` — whose `get_queryset`
re-scopes to `request.user` via `.for_user()` — so a forged cross-owner PK 400s
as "does not exist" (never a bare `PrimaryKeyRelatedField`). `validate_target`
rejects non-positive targets (T-11-input). `owner` is read-only and assigned by
the viewset's `perform_create` (T-11-04). Money is Decimal only.

NOTE: a computed `progress` SerializerMethodField is added by plan 11-03 — it is
deliberately NOT declared here.
"""
from rest_framework import serializers

from apps.accounting.models import Account
from apps.assets.models import Asset
from apps.core.serializer_fields import OwnedPrimaryKeyRelatedField

from .models import Goal


class GoalSerializer(serializers.ModelSerializer):
    # Owner-scoped M2M — the security-critical control (T-11-tenant / Pitfall 5):
    # a forged cross-owner PK resolves to "does not exist" -> 400.
    accounts = OwnedPrimaryKeyRelatedField(many=True, queryset=Account.objects.all())
    assets = OwnedPrimaryKeyRelatedField(many=True, queryset=Asset.objects.all())

    class Meta:
        model = Goal
        fields = [
            "id",
            "name",
            "target",
            "currency",
            "deadline",
            "accounts",
            "assets",
            "owner",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["owner", "created_at", "updated_at"]

    def validate_target(self, value):
        if value <= 0:
            raise serializers.ValidationError("Target must be greater than zero.")
        return value
