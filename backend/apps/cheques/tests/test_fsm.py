"""Cheque FSM tests (CHEQ-03 / D-04).

Proves the django-fsm-2 protected status machine: status defaults to "pending",
cannot be assigned directly (protected FSMField), and only advances via the three
@transition methods (cash/bounce/cancel), each guarded to source="pending". The
load-bearing side-effect here is bounce() emitting exactly one deduped
`cheque_bounced` NotificationEvent (the producer contract — a NotificationEvent
row and nothing else).

Uses the shared `alice` fixture from backend/conftest.py.
"""
from datetime import date
from decimal import Decimal

import pytest
from django_fsm import TransitionNotAllowed

from apps.cheques.models import Cheque
from apps.notifications.models import NotificationEvent


def _make_cheque(owner, **overrides):
    defaults = dict(
        owner=owner,
        direction="issued",
        counterparty="ACME Corp",
        amount=Decimal("1500.000"),
        currency="IRR",
        due_date=date(2026, 8, 1),
    )
    defaults.update(overrides)
    return Cheque.objects.create(**defaults)


@pytest.mark.django_db
class TestChequeFSM:
    def test_create_defaults_to_pending(self, alice):
        cheque = _make_cheque(alice)
        assert cheque.status == "pending"

    def test_direct_status_assignment_raises(self, alice):
        # protected=True makes direct assignment raise AttributeError -- the ONLY
        # way to change status is a @transition method (the D-04 structural guard).
        cheque = _make_cheque(alice)
        with pytest.raises(AttributeError):
            cheque.status = "cashed"

    def test_cash_advances_pending_to_cashed(self, alice):
        cheque = _make_cheque(alice)
        cheque.cash()
        assert cheque.status == "cashed"

    def test_cash_from_non_pending_raises(self, alice):
        cheque = _make_cheque(alice)
        cheque.cancel()
        cheque.save()
        with pytest.raises(TransitionNotAllowed):
            cheque.cash()

    def test_cancel_advances_pending_to_cancelled(self, alice):
        cheque = _make_cheque(alice)
        cheque.cancel()
        assert cheque.status == "cancelled"

    def test_bounce_advances_and_emits_one_event(self, alice):
        cheque = _make_cheque(alice)
        cheque.bounce()
        cheque.save()
        assert cheque.status == "bounced"

        events = NotificationEvent.objects.filter(
            owner=alice, event_type="cheque_bounced"
        )
        assert events.count() == 1
        event = events.get()
        assert event.dedupe_key == f"cheque:{cheque.pk}:bounced"
        # CLAUDE.md money rule: amount serialized as str, never float.
        assert event.context["amount"] == str(cheque.amount)
        assert isinstance(event.context["amount"], str)
        assert event.context["cheque_id"] == cheque.pk
        assert event.context["currency"] == "IRR"

    def test_bounce_is_deduped_on_rerun(self, alice):
        cheque = _make_cheque(alice)
        cheque.bounce()
        cheque.save()
        # A second bounce() (e.g. a re-run / idempotent retry) must not create a
        # duplicate event -- get_or_create on the dedupe_key guards it.
        cheque.bounce()
        assert (
            NotificationEvent.objects.filter(
                owner=alice, event_type="cheque_bounced"
            ).count()
            == 1
        )

    def test_bounce_from_non_pending_raises(self, alice):
        cheque = _make_cheque(alice)
        cheque.cash()
        cheque.save()
        with pytest.raises(TransitionNotAllowed):
            cheque.bounce()
