"""API + cross-user isolation tests for the in-app Notification surface (NOTIF-01):
list, unread-count, and mark-read, all owner-scoped and read-only.

Follows apps/accounting/tests/test_account_isolation.py's canonical isolation
template (mandated for every OwnedModel): cross-owner access returns 404-not-403,
list excludes other users' rows, and .for_user() scoping is proven at the ORM layer.
Notifications are never client-created (only InAppChannel writes rows during
dispatch), so the viewset is read-only + two actions — POST/DELETE prove 405.

Uses APIClient.force_authenticate() per the repo convention: queryset/permission
scoping is orthogonal to the real JWT flow (covered by apps/users auth tests).
"""
import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from apps.notifications.models import Notification

User = get_user_model()

LIST_URL = "/api/notifications/"
UNREAD_COUNT_URL = "/api/notifications/unread-count/"


def detail_url(pk):
    return f"/api/notifications/{pk}/"


def mark_read_url(pk):
    return f"/api/notifications/{pk}/mark-read/"


@pytest.mark.django_db
class TestNotificationApi:
    def setup_method(self):
        self.alice = User.objects.create_user(
            email="alice-notif-api@example.com", password="alice-pw-1", is_active=True
        )
        self.bob = User.objects.create_user(
            email="bob-notif-api@example.com", password="bob-pw-1", is_active=True
        )
        # Alice: two rows; created in order so the second is newest.
        self.alice_first = Notification.objects.create(
            owner=self.alice, title="Alice first", body="b1"
        )
        self.alice_second = Notification.objects.create(
            owner=self.alice, title="Alice second", body="b2"
        )
        self.bob_notification = Notification.objects.create(
            owner=self.bob, title="Bob only", body="b3"
        )

    def _client(self, user):
        client = APIClient()
        client.force_authenticate(user)
        return client

    def test_list_own_notifications_newest_first(self):
        resp = self._client(self.alice).get(LIST_URL)
        assert resp.status_code == 200
        returned_ids = [row["id"] for row in resp.data["results"]]
        # Exactly alice's two rows, newest (alice_second) first.
        assert returned_ids == [self.alice_second.id, self.alice_first.id]

    def test_unread_count(self):
        # Alice starts with 2 unread; add a third, then mark one read → count = 2? No —
        # behavior: 3 unread + 1 read → count 3. Reset alice's rows for clarity.
        Notification.objects.filter(owner=self.alice).delete()
        for i in range(3):
            Notification.objects.create(owner=self.alice, title=f"u{i}", body="x")
        read_row = Notification.objects.create(
            owner=self.alice, title="read", body="x"
        )
        read_row.read_at = read_row.created_at
        read_row.save(update_fields=["read_at"])
        resp = self._client(self.alice).get(UNREAD_COUNT_URL)
        assert resp.status_code == 200
        assert resp.data == {"count": 3}

    def test_unread_count_excludes_other_users(self):
        # Bob has one unread row of his own; it must never affect alice's count.
        resp = self._client(self.alice).get(UNREAD_COUNT_URL)
        assert resp.data["count"] == 2  # only alice_first + alice_second

    def test_mark_read(self):
        client = self._client(self.alice)
        assert client.get(UNREAD_COUNT_URL).data["count"] == 2
        resp = client.post(mark_read_url(self.alice_first.id))
        assert resp.status_code == 200
        self.alice_first.refresh_from_db()
        assert self.alice_first.read_at is not None
        assert client.get(UNREAD_COUNT_URL).data["count"] == 1
        # Idempotent: a second mark-read leaves read_at unchanged, still 200.
        first_read_at = self.alice_first.read_at
        resp2 = client.post(mark_read_url(self.alice_first.id))
        assert resp2.status_code == 200
        self.alice_first.refresh_from_db()
        assert self.alice_first.read_at == first_read_at

    def test_cannot_mark_read_other_users_notification(self):
        resp = self._client(self.alice).post(mark_read_url(self.bob_notification.id))
        assert resp.status_code == 404  # 404, not 403
        self.bob_notification.refresh_from_db()
        assert self.bob_notification.read_at is None

    def test_notifications_are_read_only(self):
        client = self._client(self.alice)
        create_resp = client.post(
            LIST_URL, {"title": "hack", "body": "x"}, format="json"
        )
        assert create_resp.status_code == 405
        delete_resp = client.delete(detail_url(self.alice_first.id))
        assert delete_resp.status_code == 405

    def test_serializer_fields(self):
        resp = self._client(self.alice).get(LIST_URL)
        assert resp.status_code == 200
        item = resp.data["results"][0]
        assert set(item.keys()) == {
            "id",
            "title",
            "body",
            "link",
            "read_at",
            "created_at",
        }

    # --- Canonical isolation template ---

    def test_cannot_retrieve_other_users_object_by_guessed_id(self):
        resp = self._client(self.alice).get(detail_url(self.bob_notification.id))
        assert resp.status_code == 404  # 404, not 403 -- don't confirm the row exists

    def test_list_excludes_other_users_rows(self):
        resp = self._client(self.alice).get(LIST_URL)
        returned_ids = {row["id"] for row in resp.data["results"]}
        assert self.bob_notification.id not in returned_ids
        assert returned_ids == {self.alice_first.id, self.alice_second.id}

    def test_owned_queryset_for_user_excludes_other_users_rows(self):
        visible_to_alice = Notification.objects.for_user(self.alice)
        assert set(visible_to_alice.values_list("id", flat=True)) == {
            self.alice_first.id,
            self.alice_second.id,
        }

    def test_unauthenticated_401(self):
        client = APIClient()
        assert client.get(LIST_URL).status_code == 401
        assert client.get(UNREAD_COUNT_URL).status_code == 401
