from rest_framework import serializers

from .models import Account, Category, IncomeSource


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
