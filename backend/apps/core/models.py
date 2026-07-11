from django.conf import settings
from django.db import models


class OwnedQuerySet(models.QuerySet):
    """QuerySet that scopes rows to a single owning user.

    `.for_user()` is the ONLY sanctioned way to read owner-scoped data — it
    never raises and never falls back to returning unfiltered data: an
    unauthenticated/None user always yields an empty queryset (`self.none()`),
    not "all rows" and not an exception.
    """

    def for_user(self, user):
        if user is None or not getattr(user, "is_authenticated", False):
            return self.none()
        return self.filter(owner=user)


class OwnedManager(models.Manager.from_queryset(OwnedQuerySet)):
    pass


class OwnedModel(models.Model):
    """Abstract base for every user-owned domain model in this project.

    Every future owned model (Account, Transaction, Cheque, etc. in later
    phases — with the deliberate exception of Phase 6's shared Asset price
    catalog, which is unscoped by design) MUST inherit this base and MUST be
    exposed only through a subclass of `OwnedModelViewSet`
    (`apps/core/viewsets.py`) — never a bare `viewsets.ModelViewSet`. This is
    what makes "forgot to filter by owner" structurally difficult rather than
    an easily-skipped `.filter(owner=request.user)` call someone can forget.

    Celery task convention (established now, applied from Phase 4+ onward once
    the first owned-data-touching task exists): any Celery task that touches
    owned data must accept `user_id` explicitly as an argument and re-derive/
    re-validate ownership *inside* the task body via
    `Model.objects.for_user(User.objects.get(pk=user_id)).get(pk=object_id)` —
    never trust a bare `object_id` alone, since a task payload is untrusted
    input in the same way a URL path parameter is. See PITFALLS.md Pitfall 7.
    """

    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="+",
        db_index=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = OwnedManager()

    class Meta:
        abstract = True


class ExampleOwnedRecord(OwnedModel):
    """Temporary Phase-1 fixture proving the OwnedModel/OwnedModelViewSet pattern works
    end-to-end via a real DRF endpoint. Phase 3 introduces the first real OwnedModel
    (Account) using this exact same base — this model may be deleted then, or kept as a
    living example. Do not build product features against this model."""

    label = models.CharField(max_length=100)

    def __str__(self):
        return self.label
