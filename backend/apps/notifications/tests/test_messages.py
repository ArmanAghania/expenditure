"""Phase-6 notification copy registry + body-interpolation coverage (Plan 06-01, Task 2).

render_message() raises ValueError on an unknown event_type (06-RESEARCH.md Pitfall 1),
so every Phase-6 event type MUST resolve to en+fa copy before any producer emits it.
Separately, the Phase-5 render_message returned the stored body VERBATIM and never read
event.context; Phase-6 reminder bodies carry {amount}/{counterparty}/{name}/{due}
placeholders, so this file also pins the body-interpolation contract: single-brace
str.format substitution from event.context, missing-key-safe (a missing key degrades to a
visible literal token, never a KeyError that crashes the dispatch worker).

These tests use a lightweight SimpleNamespace exposing .event_type AND .context — no DB
row is needed because render_message reads only those two attributes.
"""
from types import SimpleNamespace

import pytest

from apps.notifications.messages import render_message

CHEQUE_TYPES = ["cheque_due_soon", "cheque_due_today", "cheque_overdue", "cheque_bounced"]
OCCURRENCE_TYPES = ["occurrence_due_soon", "occurrence_due_today", "occurrence_overdue"]
PHASE6_TYPES = CHEQUE_TYPES + OCCURRENCE_TYPES


def _event(event_type, context=None):
    return SimpleNamespace(event_type=event_type, context=context or {})


def test_phase6_event_types():
    """All 7 Phase-6 types resolve for both en and fa without ValueError, with the
    documented LINKS targets and static titles."""
    for event_type in PHASE6_TYPES:
        # cheque_* need amount/counterparty/due; occurrence_* need name/amount/due.
        context = {
            "amount": "1,000",
            "counterparty": "Acme",
            "name": "Rent",
            "due": "2026-07-20",
            "stage": "lead",
        }
        for locale in ("en", "fa"):
            rendered = render_message(_event(event_type, context), locale)
            assert rendered.title  # non-empty static title
            assert rendered.body
            if event_type in CHEQUE_TYPES:
                assert rendered.link == "/cheques"
            else:
                assert rendered.link == "/recurring"

    # Spot-check exact copy + link targets.
    r = render_message(_event("cheque_due_soon", {"amount": "1,000", "counterparty": "Acme", "due": "2026-07-20"}), "en")
    assert r.title == "Cheque due soon"
    assert r.link == "/cheques"
    r = render_message(_event("occurrence_overdue", {"name": "Rent", "amount": "1,000", "due": "2026-07-20"}), "en")
    assert r.title == "Payment overdue"
    assert r.link == "/recurring"


def test_body_interpolates_context():
    """The body is substituted from event.context, leaving no residual braces."""
    r = render_message(
        _event(
            "cheque_due_soon",
            {"amount": "1,000", "counterparty": "Acme", "due": "2026-07-20", "stage": "lead"},
        ),
        "en",
    )
    assert "1,000" in r.body
    assert "Acme" in r.body
    assert "2026-07-20" in r.body
    assert "{" not in r.body and "}" not in r.body

    r_fa = render_message(
        _event("cheque_due_soon", {"amount": "۱٬۰۰۰", "counterparty": "آکمه", "due": "۱۴۰۵/۰۴/۲۹"}),
        "fa",
    )
    assert "۱٬۰۰۰" in r_fa.body
    assert "آکمه" in r_fa.body
    assert "{" not in r_fa.body and "}" not in r_fa.body

    r_occ = render_message(
        _event("occurrence_overdue", {"name": "Rent", "amount": "500", "due": "2026-07-01"}),
        "en",
    )
    assert "Rent" in r_occ.body
    assert "500" in r_occ.body
    assert "2026-07-01" in r_occ.body
    assert "{" not in r_occ.body and "}" not in r_occ.body


def test_missing_context_key_does_not_crash():
    """A placeholder-bearing type rendered with an EMPTY context must not raise —
    a missing key degrades to a visible literal token, keeping the dispatch worker alive."""
    for event_type in PHASE6_TYPES:
        for locale in ("en", "fa"):
            rendered = render_message(_event(event_type, {}), locale)
            assert rendered.body  # returns, does not raise


def test_test_event_interpolation_is_noop():
    """The existing `test` event has no placeholders, so format_map is a byte-for-byte
    no-op regardless of the (arbitrary) context — the Phase-5 regression stays green."""
    baseline = render_message(_event("test", {}), "en")
    with_context = render_message(
        _event("test", {"amount": "1,000", "unexpected": "value"}), "en"
    )
    assert with_context.body == baseline.body
    assert with_context.title == baseline.title


def test_unknown_event_type_still_raises():
    """An unrelated unknown type still raises ValueError (regression guard unchanged)."""
    with pytest.raises(ValueError):
        render_message(_event("bogus_event", {}), "en")
