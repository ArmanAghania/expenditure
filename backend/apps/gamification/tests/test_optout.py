"""GAME-04 / D-05 — the reconcile ALWAYS computes, regardless of opt-out (RED→GREEN).

The `gamification_enabled` flag is a FRONTEND-only surface toggle: it hides the
streak/badge/points UI but must NEVER gate backend compute. So a user who has
opted out still accrues badges silently — re-enabling later shows an uninterrupted
history rather than a gap (T-12-optout). The task deliberately never reads the flag
(the GREEN grep gate asserts its absence from tasks.py).

(The endpoint STILL returning that history is covered in 12-05's view tests.)
"""
from datetime import date, datetime
from zoneinfo import ZoneInfo

import pytest

pytestmark = pytest.mark.django_db

TEHRAN = ZoneInfo("Asia/Tehran")


def test_computes_while_hidden(user, make_account, make_category, make_txn):
    """With gamification_enabled=False the reconcile STILL awards badges (D-05)."""
    from apps.assets.models import Asset
    from apps.gamification.models import EarnedBadge
    from apps.gamification.tasks import reconcile_gamification

    # Opt OUT — the frontend would hide the surfaces; the backend must not stop.
    user.settings.gamification_enabled = False
    user.settings.save(update_fields=["gamification_enabled"])

    # Qualifying history for at least the feature-adoption family.
    make_txn(
        user,
        created_at=datetime(2026, 6, 1, 12, 0, tzinfo=TEHRAN),
        date=date(2026, 6, 1),
        account=make_account(user),
        category=make_category(user),
    )
    Asset.objects.create(owner=user, kind="manual", name="Car")

    reconcile_gamification()

    slugs = set(
        EarnedBadge.objects.for_user(user).values_list("badge_slug", flat=True)
    )
    assert {"feature_txn", "feature_asset"} <= slugs
