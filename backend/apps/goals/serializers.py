"""Goals HTTP contract (GOAL-01/GOAL-02).

The M2M `accounts`/`assets` are the top threat surface this phase (cross-tenant
link, T-11-tenant): they use `OwnedPrimaryKeyRelatedField` — whose `get_queryset`
re-scopes to `request.user` via `.for_user()` — so a forged cross-owner PK 400s
as "does not exist" (never a bare `PrimaryKeyRelatedField`). `validate_target`
rejects non-positive targets (T-11-input). `owner` is read-only and assigned by
the viewset's `perform_create` (T-11-04). Money is Decimal only.

A read-only `progress` SerializerMethodField (plan 11-03 / GOAL-03) exposes the
auto-derived progress dict on every list/detail payload — mirroring
`AccountSerializer.current_balance` (a computed field backed by a service). It
resolves the request user's `default_currency` from `UserSettings` (fallback
"IRR") and delegates to `goals.services.goal_progress`, which composes only the
goal's LINKED account/asset legs (never the full net worth).
"""
from rest_framework import serializers

from apps.accounting.models import Account
from apps.assets.models import Asset
from apps.core.serializer_fields import OwnedPrimaryKeyRelatedField

from .models import Goal
from .services import goal_progress


class GoalSerializer(serializers.ModelSerializer):
    # Owner-scoped M2M — the security-critical control (T-11-tenant / Pitfall 5):
    # a forged cross-owner PK resolves to "does not exist" -> 400.
    accounts = OwnedPrimaryKeyRelatedField(many=True, queryset=Account.objects.all())
    assets = OwnedPrimaryKeyRelatedField(many=True, queryset=Asset.objects.all())
    # GOAL-03: auto-derived progress dict (current/target/progress_pct/is_stale/
    # last_successful_fetch_at). Read-only, computed per request via goal_progress.
    progress = serializers.SerializerMethodField()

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
            "progress",
            "owner",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["owner", "created_at", "updated_at"]

    def validate_target(self, value):
        if value <= 0:
            raise serializers.ValidationError("Target must be greater than zero.")
        return value

    def get_progress(self, obj):
        # Resolve the request user's default_currency from UserSettings (fallback
        # "IRR"). getattr with a default safely handles a user without a settings
        # row (Django's RelatedObjectDoesNotExist subclasses AttributeError) —
        # mirroring apps/reporting/services.net_worth's currency resolution.
        request = self.context["request"]
        user = request.user
        default_currency = getattr(
            getattr(user, "settings", None), "default_currency", "IRR"
        )
        return goal_progress(obj, user, default_currency)
