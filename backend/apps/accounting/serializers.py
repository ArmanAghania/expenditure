from rest_framework import serializers

from .models import Account, Category


class AccountSerializer(serializers.ModelSerializer):
    class Meta:
        model = Account
        fields = ["id", "name", "currency", "opening_balance", "is_archived", "owner", "created_at", "updated_at"]
        read_only_fields = ["owner", "created_at", "updated_at"]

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
