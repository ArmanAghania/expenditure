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
class UserSettings(models.Model):
    user = models.OneToOneField(
        "users.User", on_delete=models.CASCADE, related_name="settings"
    )
    default_currency = models.CharField(max_length=10, default="IRR")
    locale = models.CharField(max_length=10, default="fa")
    calendar_pref = models.CharField(max_length=10, default="jalali")
    telegram_chat_id = models.CharField(max_length=64, blank=True, null=True)
