from rest_framework import serializers

from .models import ExampleOwnedRecord


class ExampleOwnedRecordSerializer(serializers.ModelSerializer):
    class Meta:
        model = ExampleOwnedRecord
        fields = ["id", "label", "owner", "created_at", "updated_at"]
        read_only_fields = ["owner"]
