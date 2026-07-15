"""Phase 5 notification-pipeline models.

Six models back the Event -> Dispatcher -> Channel Adapter architecture locked in
research/ARCHITECTURE.md (and CLAUDE.md's key decisions): every reminder-producing
feature in later phases creates a NotificationEvent and nothing else. This plan
(05-01) creates only the tables + the preference auto-create signal/backfill; the
dispatcher task, channel adapters, and API surface land in later Phase-5 plans.

House style (whole repo): every model carries a docstring citing the decision ID
(D-xx), pitfall, or RESEARCH section that mandates its shape.
"""
import secrets
from datetime import timedelta

from django.core.validators import MaxValueValidator
from django.db import models
from django.utils import timezone

from apps.core.models import OwnedModel

# --- Module-level choices (apps/accounting/models.py convention: X_CHOICES tuples) ---

# Only "test" exists this phase -- the D-07 test-notification button is the sole
# producer. Phase 6 adds real due-date event types (cheque/bill/installment) without
# touching the dispatcher contract.
EVENT_TYPE_CHOICES = [("test", "Test notification")]

CHANNEL_CHOICES = [
    ("in_app", "In-app"),
    ("email", "Email"),
    ("telegram", "Telegram"),
]

# Per-channel per-event delivery outcomes. `skipped` = preference disabled;
# `not_configured` = channel lacks required config (no bot token / no linked chat_id)
# and degrades gracefully rather than raising (RESEARCH Pattern 6); `failed` = transient
# (retryable); `failed_permanent` = e.g. Telegram 403 user-blocked, never retried
# (RESEARCH Pitfall 2).
DELIVERY_STATUS_CHOICES = [
    ("sent", "Sent"),
    ("skipped", "Skipped"),
    ("failed", "Failed"),
    ("failed_permanent", "Failed permanently"),
    ("not_configured", "Not configured"),
]

# Telegram deep-link code lifetime (D-01). Short-lived one-time codes limit the
# guessing/replay window (RESEARCH Security Domain).
LINK_CODE_TTL_MINUTES = 15


class NotificationEvent(OwnedModel):
    """A single thing-worth-notifying-about, created by a producer (this phase: the
    D-07 test button; Phase 6+: due-date scans). A post_save signal (Plan 05-05)
    queues dispatch_notification on commit; this plan only creates the table.

    `context` carries a producer-supplied payload the message renderer consumes.
    CLAUDE.md money rule: any Decimal placed in `context` MUST be serialized as a
    string, never a float -- JSONField would otherwise coerce it to float.

    `dedupe_key` is nullable by design this phase (RESEARCH Open Question 3, RESOLVED):
    the test button always passes null so every click fires a fresh event; Phase 6
    defines key construction so a daily due-date scan cannot double-fire. The
    conditional UniqueConstraint below enforces uniqueness only when a key is set.
    """

    event_type = models.CharField(max_length=32, choices=EVENT_TYPE_CHOICES)
    context = models.JSONField(default=dict, blank=True)
    dedupe_key = models.CharField(max_length=255, null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["owner", "dedupe_key"],
                condition=models.Q(dedupe_key__isnull=False),
                name="uniq_owner_dedupe_key_notnull",
            )
        ]

    def __str__(self):
        return f"{self.event_type} for {self.owner_id}"


class Notification(OwnedModel):
    """An owner-scoped in-app notification row (NOTIF-01), written by InAppChannel
    during dispatch. `read_at` null = unread; the bell badge counts unread rows and
    per-item mark-read stamps `read_at` (D-04). `link` is an optional client-route
    string (null for the test event per UI-SPEC S3), never an external URL.
    """

    title = models.CharField(max_length=200)
    body = models.TextField()
    link = models.CharField(max_length=255, null=True, blank=True)
    read_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]  # closes Phase 1's UnorderedObjectListWarning item
        indexes = [
            # Serves the unread-count query .filter(owner=..., read_at__isnull=True).
            models.Index(fields=["owner", "read_at"]),
        ]

    def __str__(self):
        return self.title


class NotificationDeliveryLog(OwnedModel):
    """One row per (event, channel) delivery attempt -- the dispatcher's idempotency
    ledger (RESEARCH Pitfall 2): before sending on a channel it skips if a `sent` log
    already exists, so a task retry never re-sends a succeeded channel.

    `owner` is denormalized from event.owner at create time (the dispatch task sets it)
    so OwnedModelAdmin scoping and .for_user() work on this model directly.

    `detail` is a short human-readable reason. SECURITY (RESEARCH Pitfall 5): it MUST
    NEVER contain bot-token material, full request URLs, or client reprs.
    """

    event = models.ForeignKey(
        NotificationEvent, on_delete=models.CASCADE, related_name="delivery_logs"
    )
    channel = models.CharField(max_length=16, choices=CHANNEL_CHOICES)
    status = models.CharField(max_length=32, choices=DELIVERY_STATUS_CHOICES)
    detail = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.channel}:{self.status} (event {self.event_id})"


class TelegramLinkCode(OwnedModel):
    """A one-time deep-link code (D-01) for the t.me/<bot>?start=<code> linking flow.
    The polling task (Plan 05-04) claims it atomically on a matching `/start <code>`
    message. Codes are single-use (`used_at`) and short-lived (`expires_at`).
    """

    code = models.CharField(max_length=64, unique=True)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)
    claimed_chat_id = models.CharField(max_length=64, blank=True, default="")

    def __str__(self):
        return f"link-code {self.code[:6]}... for {self.owner_id}"

    @classmethod
    def issue(cls, owner):
        """One-time deep-link code (D-01). secrets.token_urlsafe(24) -> 32 base64url
        chars, exactly Telegram's allowed start-payload charset (A-Za-z0-9_-, max 64
        chars). 24 bytes ~= 192 bits of CSPRNG entropy -- never hand-roll randomness
        (RESEARCH Don't-Hand-Roll)."""
        return cls.objects.create(
            owner=owner,
            code=secrets.token_urlsafe(24),
            expires_at=timezone.now() + timedelta(minutes=LINK_CODE_TTL_MINUTES),
        )


class NotificationPreference(models.Model):
    """Per-user channel toggles + one global lead time (NOTIF-04, D-05).

    Deliberately mirrors the UserSettings 1:1 shape, NOT OwnedModel: OwnedModel's
    `related_name="+"` would break the dispatcher's `event.owner.notification_preference`
    reverse access, and a per-user singleton is not list-shaped (RESEARCH Pattern 5).
    Auto-created by a post_save(User) signal (Task 2), exactly like UserSettings.

    `telegram_enabled=True` is harmless while unlinked -- the Telegram channel simply
    logs `not_configured`. `lead_time_days` (D-05/D-06) is stored and exposed now but
    consumed only by Phase 6's dispatch_due_reminders scan -- deliberately nothing reads
    it yet; that is expected, not dead code.
    """

    user = models.OneToOneField(
        "users.User",
        on_delete=models.CASCADE,
        related_name="notification_preference",
    )
    in_app_enabled = models.BooleanField(default=True)
    email_enabled = models.BooleanField(default=True)
    telegram_enabled = models.BooleanField(default=True)
    lead_time_days = models.PositiveSmallIntegerField(
        default=3, validators=[MaxValueValidator(30)]
    )

    def __str__(self):
        return f"preferences for {self.user_id}"

    def channel_enabled(self, name: str) -> bool:
        """Dispatcher entry point: is `name` (in_app/email/telegram) enabled for this
        user? KeyError on an unknown channel name is intentional -- channel names are
        server-side constants, never client input."""
        return {
            "in_app": self.in_app_enabled,
            "email": self.email_enabled,
            "telegram": self.telegram_enabled,
        }[name]


class TelegramBotState(models.Model):
    """Singleton (pk=1) holding the Telegram getUpdates poll offset (RESEARCH Pattern 3
    / Pitfall 6). Persisting the offset in the DB (not the Valkey cache) makes it
    durable across cache flushes; the offset is persisted AFTER a batch is processed so
    a crash re-polls rather than drops updates (single-use link codes make re-polling an
    already-seen batch harmless).
    """

    last_update_id = models.BigIntegerField(null=True, blank=True)

    def __str__(self):
        return f"TelegramBotState(last_update_id={self.last_update_id})"

    @classmethod
    def load(cls):
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj

    def next_offset(self):
        """getUpdates offset must be one greater than the highest processed update_id
        (RESEARCH Pattern 2). None on a fresh install fetches the backlog."""
        return None if self.last_update_id is None else self.last_update_id + 1

    def set_last_update_id(self, value: int):
        self.last_update_id = value
        self.save(update_fields=["last_update_id"])
