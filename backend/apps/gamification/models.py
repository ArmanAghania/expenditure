"""Gamification models (GAME-02/GAME-03).

The single stored artifact of the gamification app: an APPEND-ONLY, immutable
per-(owner, badge_slug, period) award row. A structural twin of
`apps/predictions/models.py:23-56` (PredictionSnapshot) — same OwnedModel base,
same "the UniqueConstraint IS the immutability guarantee" shape.

Immutability / never-award-twice (Pitfall 2) is expressed structurally as a
`UniqueConstraint(owner, badge_slug, period)`: every award path in later plans
only ever `get_or_create`s against it — the FIRST write per key wins and every
later run of the daily reconcile beat is a no-op. A row is NEVER `.update()`d or
deleted — it is the locked source of truth the badge gallery + last-seen toast
read back. `points` is a plain integer (this phase renders no money — no Decimal,
no formatMoney); it is snapshotted FROM `catalog.BADGES` at award time so a later
re-pricing never rewrites past awards.
"""
from django.db import models

from apps.core.models import OwnedModel


class EarnedBadge(OwnedModel):
    """A single immutable badge award. One row per (owner, badge_slug, period).

    `period=""` for one-time badges (streak/volume/goal/feature/on-time); a Jalali
    `"{YYYY-MM}:{category_id}"` bucket for the repeatable per-month under-budget
    badges (hence the widened 32-char field, vs PredictionSnapshot's 7). NEVER
    updated or deleted.

    The inherited `created_at` (auto_now_add, from OwnedModel) IS the earned
    timestamp — used for gallery ordering and the client last-seen toast compare.
    Do NOT add a second `earned_at` field (12-PATTERNS gotcha): PredictionSnapshot
    relies on inherited `created_at` the same way.
    """

    badge_slug = models.CharField(max_length=64)  # FK-in-spirit into catalog.BADGES
    # "" = one-time; "{jalali YYYY-MM}:{category_id}" for repeatable under-budget.
    period = models.CharField(max_length=32, blank=True, default="")
    points = models.PositiveIntegerField(default=0)  # snapshotted from catalog at award time

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [
            models.UniqueConstraint(  # the never-award-twice key — get_or_create only
                fields=["owner", "badge_slug", "period"],
                name="uniq_earned_badge_owner_slug_period",
            ),
        ]

    def __str__(self):
        return f"{self.owner_id}:{self.badge_slug}:{self.period or '-'} (+{self.points})"
