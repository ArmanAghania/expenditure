"""Attachment wire contract (07-04, DOCS-01/DOCS-02).

`AttachmentSerializer` is the HTTP surface over the `Attachment` model. It is a
thin validate-and-delegate layer (ARCHITECTURE thin-api mandate): the write path
maps the two targets via `OwnedPrimaryKeyRelatedField` (so a cross-owner or
unknown `transaction`/`cheque` id 400s as "does not exist", preserving the
404-not-403 convention at the field level, T-07-08), mirrors the DB
`attachment_exactly_one_target` CheckConstraint in `validate()` for a clean 400
instead of an IntegrityError 500 (T-07-02), and hands the raw `file` plus the
validated targets to `services.process_upload`, which owns all sniff / size /
HEIC-convert / thumbnail / save logic (07-03).

The read path exposes `file_url`/`thumbnail_url` as presigned SeaweedFS GET
SerializerMethodFields (D-11). The owner check on these is STRUCTURAL: they are
only ever serialized from `AttachmentViewSet.get_queryset()`, which is
owner-scoped, so a cross-owner id 404s BEFORE any url is minted (T-07-06). The
server-derived metadata (`owner`/`original_filename`/`content_type`/`size_bytes`
/`created_at`) is read-only — the client never dictates it.
"""
from rest_framework import serializers

from apps.accounting.models import Transaction
from apps.cheques.models import Cheque
from apps.core.serializer_fields import OwnedPrimaryKeyRelatedField

from . import services
from .models import Attachment


class AttachmentSummarySerializer(serializers.ModelSerializer):
    """Lightweight row-indicator summary (D-09) embedded in the Transaction and
    Cheque LIST serializers via `prefetch_related("attachments")` (no N+1). It
    deliberately carries only {id, thumbnail_url, content_type} — enough for the
    list-row paperclip/thumbnail + count — and NEVER `file_url`, which the
    lightbox mints lazily on demand from the detail endpoint."""

    thumbnail_url = serializers.SerializerMethodField()

    class Meta:
        model = Attachment
        fields = ["id", "thumbnail_url", "content_type"]

    def get_thumbnail_url(self, obj):
        return obj.thumbnail.url if obj.thumbnail else None


class AttachmentSerializer(serializers.ModelSerializer):
    transaction = OwnedPrimaryKeyRelatedField(
        queryset=Transaction.objects.all(), required=False, allow_null=True
    )
    cheque = OwnedPrimaryKeyRelatedField(
        queryset=Cheque.objects.all(), required=False, allow_null=True
    )
    # The raw upload comes IN but is never echoed back — the client reads bytes
    # via the presigned file_url instead.
    file = serializers.FileField(write_only=True)
    # Presigned SeaweedFS GETs (see Pattern 5). Only serialized from the
    # owner-scoped queryset, so unmintable cross-owner.
    file_url = serializers.SerializerMethodField()
    thumbnail_url = serializers.SerializerMethodField()

    class Meta:
        model = Attachment
        fields = [
            "id",
            "transaction",
            "cheque",
            "file",
            "file_url",
            "thumbnail_url",
            "original_filename",
            "content_type",
            "size_bytes",
            "owner",
            "created_at",
        ]
        read_only_fields = [
            "owner",
            "original_filename",
            "content_type",
            "size_bytes",
            "created_at",
        ]

    def validate(self, attrs):
        # API-layer mirror of the DB CheckConstraint -> a clean 400 instead of an
        # IntegrityError 500 (defense in depth — the DB rejects it too).
        has_txn = attrs.get("transaction") is not None
        has_chq = attrs.get("cheque") is not None
        if has_txn == has_chq:
            raise serializers.ValidationError({"detail": "exactly_one_target"})
        return attrs

    def create(self, validated_data):
        # owner is injected by OwnedModelViewSet.perform_create(owner=...).
        upload = validated_data.pop("file")
        owner = validated_data.pop("owner")
        return services.process_upload(owner=owner, upload=upload, **validated_data)

    def get_file_url(self, obj):
        return obj.file.url

    def get_thumbnail_url(self, obj):
        return obj.thumbnail.url if obj.thumbnail else None
