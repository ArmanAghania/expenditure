"""Cross-user data-isolation integration tests for AUTH-05, targeting the
ExampleOwnedRecord fixture (apps.core.models.ExampleOwnedRecord +
apps.core.viewsets.ExampleOwnedRecordViewSet, Plan 01-04) via
/api/_internal/example-owned-records/.

This file is the canonical TEMPLATE per RESEARCH.md Pattern 3: every later phase's
own OwnedModel subclass (Account, Transaction, Cheque, etc.) MUST add an equivalent
isolation test suite following this exact shape (list/retrieve/update/delete by
guessed ID all return 404-not-403, plus an ORM-level for_user() exclusion test) —
copy this structure, don't invent a new one.

Uses APIClient.force_authenticate() rather than a real JWT login flow, since JWT
auth (Plan 01-07) is orthogonal to the queryset/permission-scoping logic this file
proves — the same technique Plan 01-04 used for its own live verification. This
means these tests do not depend on Plan 01-07's auth work and should already be
runnable/GREEN against the OwnedModel pattern implemented in Plan 01-04.
"""
import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from apps.core.models import ExampleOwnedRecord

User = get_user_model()

LIST_URL = "/api/_internal/example-owned-records/"


def detail_url(pk):
    return f"/api/_internal/example-owned-records/{pk}/"


@pytest.mark.django_db
class TestExampleOwnedRecordIsolation:
    def setup_method(self):
        self.alice = User.objects.create_user(
            email="alice-iso@example.com", password="alice-iso-pw-1", is_active=True
        )
        self.bob = User.objects.create_user(
            email="bob-iso@example.com", password="bob-iso-pw-1", is_active=True
        )
        self.alice_record = ExampleOwnedRecord.objects.create(owner=self.alice, label="Alice's record")
        self.bob_record = ExampleOwnedRecord.objects.create(owner=self.bob, label="Bob's record")

    def test_list_returns_only_own_rows(self):
        client = APIClient()
        client.force_authenticate(self.alice)
        resp = client.get(LIST_URL)
        assert resp.status_code == 200
        returned_ids = {row["id"] for row in resp.data["results"]}
        assert returned_ids == {self.alice_record.id}

    def test_cannot_retrieve_other_users_object_by_guessed_id(self):
        client = APIClient()
        client.force_authenticate(self.alice)
        resp = client.get(detail_url(self.bob_record.id))
        assert resp.status_code == 404  # 404, not 403 — don't confirm the row exists at all

    def test_cannot_update_other_users_object_by_guessed_id(self):
        client = APIClient()
        client.force_authenticate(self.alice)
        resp = client.patch(detail_url(self.bob_record.id), {"label": "hijacked"}, format="json")
        assert resp.status_code == 404
        self.bob_record.refresh_from_db()
        assert self.bob_record.label == "Bob's record"

    def test_cannot_delete_other_users_object_by_guessed_id(self):
        client = APIClient()
        client.force_authenticate(self.alice)
        resp = client.delete(detail_url(self.bob_record.id))
        assert resp.status_code == 404
        assert ExampleOwnedRecord.objects.filter(pk=self.bob_record.id).exists()

    def test_owned_queryset_for_user_excludes_other_users_rows(self):
        visible_to_alice = ExampleOwnedRecord.objects.for_user(self.alice)
        assert list(visible_to_alice.values_list("id", flat=True)) == [self.alice_record.id]
