"""Message registry (Task 2) + channel adapters (Task 3) — Plan 05-03.

The render tests assert the test-event copy is byte-identical to 05-UI-SPEC.md's
Copywriting Contract ``[backend]`` rows in both locales (the fa body legitimately
contains U+200C ZWNJ in the Persian compound words — that is per the UI-SPEC, not an
encoding error). The adapter tests prove the three-channel fan-out contract with per-
channel graceful degradation and redacted error details.
"""
from types import SimpleNamespace

import pytest

from apps.notifications.messages import RenderedMessage, render_message

# --- Expected test-event copy, verbatim from 05-UI-SPEC.md [backend] rows ---
TEST_TITLE_EN = "Test notification"
TEST_BODY_EN = (
    "Your notification channels are working. "
    "This test was sent from your Expenditure settings."
)
TEST_TITLE_FA = "اعلان آزمایشی"
TEST_BODY_FA = (
    "کانال‌های اعلان شما به‌درستی کار می‌کنند. "
    "این پیام آزمایشی از تنظیمات Expenditure شما ارسال شده است."
)


def _event(event_type: str):
    """render_message only reads ``event.event_type`` — a stub avoids a DB round-trip."""
    return SimpleNamespace(event_type=event_type)


class TestRenderMessage:
    def test_render_test_event_en(self):
        msg = render_message(_event("test"), "en")
        assert isinstance(msg, RenderedMessage)
        assert msg.title == TEST_TITLE_EN
        assert msg.body == TEST_BODY_EN
        assert msg.link is None

    def test_render_test_event_fa(self):
        msg = render_message(_event("test"), "fa")
        assert msg.title == TEST_TITLE_FA
        assert msg.body == TEST_BODY_FA
        assert msg.link is None

    def test_unknown_event_type_raises_naming_the_type(self):
        with pytest.raises(ValueError) as exc:
            render_message(_event("bogus"), "en")
        assert "bogus" in str(exc.value)

    def test_unknown_locale_falls_back_to_en(self):
        msg = render_message(_event("test"), "de")
        assert msg.title == TEST_TITLE_EN
        assert msg.body == TEST_BODY_EN
