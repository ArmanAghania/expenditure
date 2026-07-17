"""Attachment model -- the load-bearing Phase-7 table.

An Attachment is receipt/document proof (image or PDF) bound to EXACTLY ONE of a
Transaction or a Cheque (D-02), owned by the uploading user (OwnedModel / D-03).

Link mechanism (07-RESEARCH.md Pattern 1): two nullable ForeignKeys + a DB
CheckConstraint enforcing exactly-one-target, chosen over a GenericForeignKey so
we keep DB-level referential integrity, DB-level CASCADE (D-12), and reuse the
project's OwnedPrimaryKeyRelatedField cross-owner write guard. Both FKs are
on_delete=CASCADE so deleting the parent Transaction/Cheque deletes the
attachment rows (and the post_delete signal removes the underlying S3 objects).

Storage keys (`_attachment_key`/`_thumbnail_key`) are per-owner UUID paths and
NEVER contain the client filename -- a path-traversal / collision defense
(T-07-05). The original filename is kept only as the `original_filename`
metadata column.
"""
import os
import uuid

from django.db import models

from apps.core.models import OwnedModel


def _attachment_key(instance, filename):
    # UUID key partitioned by owner -- never uses the client filename in the S3
    # key (path-traversal / collision defense). Original name is metadata only.
    # The extension is carried over from the SERVER-chosen storage filename
    # (original.jpg / <uuid>.pdf, never the client name) so django-storages'
    # mimetypes.guess_type(key) derives a Content-Type that matches the
    # authoritative `content_type` column, instead of application/octet-stream
    # (WR-02) -- and, for PDFs, forces application/pdf on write (CR-02).
    ext = os.path.splitext(filename)[1].lower()
    return f"attachments/{instance.owner_id}/{uuid.uuid4().hex}/original{ext}"


def _thumbnail_key(instance, filename):
    return f"attachments/{instance.owner_id}/{uuid.uuid4().hex}/thumb.jpg"


class Attachment(OwnedModel):
    transaction = models.ForeignKey(
        "accounting.Transaction",
        on_delete=models.CASCADE,
        related_name="attachments",
        null=True,
        blank=True,
    )
    cheque = models.ForeignKey(
        "cheques.Cheque",
        on_delete=models.CASCADE,
        related_name="attachments",
        null=True,
        blank=True,
    )
    # FileField with no explicit storage= auto-uses STORAGES["default"] (SeaweedFS).
    file = models.FileField(upload_to=_attachment_key)
    thumbnail = models.FileField(upload_to=_thumbnail_key, null=True, blank=True)
    original_filename = models.CharField(max_length=255)
    content_type = models.CharField(max_length=100)  # AUTHORITATIVE sniffed type
    size_bytes = models.PositiveIntegerField()  # stored (converted) object size

    class Meta:
        ordering = ["created_at", "id"]
        constraints = [
            models.CheckConstraint(
                condition=(
                    models.Q(transaction__isnull=False, cheque__isnull=True)
                    | models.Q(transaction__isnull=True, cheque__isnull=False)
                ),
                name="attachment_exactly_one_target",
            ),
        ]
        indexes = [
            models.Index(fields=["owner", "transaction"]),
            models.Index(fields=["owner", "cheque"]),
        ]

    def __str__(self):
        target = self.transaction_id or self.cheque_id
        return f"Attachment {self.pk} ({self.original_filename}) -> {target}"
