from django.contrib.auth.base_user import BaseUserManager
from django.contrib.auth.models import AbstractUser
from django.db import models


class UserManager(BaseUserManager):
    """Custom manager required because AbstractUser's inherited UserManager.create_user()
    signature is create_user(username, email=None, password=None, **extra_fields) — since
    this model removes `username` entirely, any create_user(email=..., password=...) call
    (used by Plan 01-06's conftest.py fixtures and factories.py) would otherwise raise a
    TypeError/AttributeError. This manager makes email the required, sole identifying field."""

    use_in_migrations = True

    def create_user(self, email, password=None, **extra_fields):
        if not email:
            raise ValueError("Email is required")
        email = self.normalize_email(email)
        user = self.model(email=email, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, email, password=None, **extra_fields):
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        return self.create_user(email, password, **extra_fields)


class User(AbstractUser):
    username = None
    email = models.EmailField(unique=True)

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = []

    objects = UserManager()


# UserSettings is created in this same migration (not deferred to Phase 2) purely for
# referential simplicity: the User model and its 1:1 settings row are established together
# now so no later migration has to alter the users app to add the relation. Phase 2 is what
# populates/exposes the locale-specific fields via API — this plan only creates the table,
# per RESEARCH.md Open Question 2's guidance to avoid scope-creeping Phase 2's behavior into
# Phase 1, while still avoiding a disruptive schema change later.

# Phase 2 (Plan 02-02): choices= constraints added to close a genuine gap -- these fields
# were previously unconstrained free-text CharFields, so any string could be persisted and
# would then be silently ignored/mishandled by the frontend. `XAU` (real ISO 4217
# precious-metals code) is the deliberate gold-equivalent choice per CONTEXT.md D-05, so
# Phase 8/9's asset-pricing work can reuse the same identifier.
LOCALE_CHOICES = [("fa", "Persian"), ("en", "English")]
CALENDAR_CHOICES = [("jalali", "Jalali"), ("gregorian", "Gregorian")]
CURRENCY_CHOICES = [
    ("IRR", "Iranian Rial"),
    ("USD", "US Dollar"),
    ("EUR", "Euro"),
    ("XAU", "Gold (troy ounce equivalent)"),
]


class UserSettings(models.Model):
    user = models.OneToOneField(
        "users.User", on_delete=models.CASCADE, related_name="settings"
    )
    default_currency = models.CharField(
        max_length=10, default="IRR", choices=CURRENCY_CHOICES
    )
    locale = models.CharField(max_length=10, default="fa", choices=LOCALE_CHOICES)
    calendar_pref = models.CharField(
        max_length=10, default="jalali", choices=CALENDAR_CHOICES
    )
    telegram_chat_id = models.CharField(max_length=64, blank=True, null=True)
    # Phase 12 (Plan 12-02, GAME-04 / D-05): opt-OUT of gamification surfaces.
    # default=True → gamification is on-by-default for every existing/new row; the
    # flag is read ONLY by the frontend to hide streak/badge/points UI — the backend
    # keeps computing regardless (no data-gating on this flag by design). Must be added
    # to UserSettingsSerializer's explicit whitelist or it is invisible to the API
    # (RESEARCH.md Pitfall 6: a new UserSettings field silently resets otherwise).
    gamification_enabled = models.BooleanField(default=True)
