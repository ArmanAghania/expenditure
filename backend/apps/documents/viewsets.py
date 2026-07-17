"""Attachment HTTP surface (07-04, DOCS-01/DOCS-02).

`AttachmentViewSet` is an `OwnedModelViewSet` (list/create/retrieve/destroy) —
owner scoping (404-not-403) and `perform_create(owner=request.user)` come from
the base and cannot be forgotten. It adds `MultiPartParser`/`FormParser` for the
multipart upload body and `filterset_fields=["transaction","cheque"]` so the
gallery/dialog can fetch a single record's attachments via
`?transaction=<id>` / `?cheque=<id>` (still owner-scoped).

No custom `destroy` is needed: the target FKs are CASCADE (not PROTECT) and the
`post_delete` signal (07-01) removes the underlying S3 objects on commit, so a
plain owned delete already does the right thing (D-12).
"""
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework.parsers import FormParser, MultiPartParser

from apps.core.viewsets import OwnedModelViewSet

from .models import Attachment
from .serializers import AttachmentSerializer


class AttachmentViewSet(OwnedModelViewSet):
    queryset = Attachment.objects.all()  # OwnedModelViewSet scopes to owner -> 404-not-403
    serializer_class = AttachmentSerializer
    parser_classes = [MultiPartParser, FormParser]
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["transaction", "cheque"]
    # Only create/list/retrieve/destroy are intended (see module docstring).
    # PUT/PATCH are DELIBERATELY not exposed: the whole upload-validation /
    # conversion pipeline (services.process_upload -> sniff + 10 MB cap +
    # decompression-bomb guard + HEIC->JPEG + thumbnail) runs ONLY in create().
    # DRF's default ModelSerializer.update would write raw client bytes straight
    # to storage while content_type/size_bytes go stale -- bypassing the entire
    # D-04/D-06 security gate. Restricting the method set closes that hole (CR-01).
    http_method_names = ["get", "post", "delete", "head", "options"]
