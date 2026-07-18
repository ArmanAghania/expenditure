"""Goals HTTP surface (GOAL-01/GOAL-02).

Owner-scoped CRUD over goals via `OwnedModelViewSet` — `.for_user()` scoping,
`IsAuthenticated`, and `perform_create(owner=...)` are automatic (never a bare
`ModelViewSet`). `get_queryset` prefetches the M2M + the assets' valuations to
keep progress computation (plan 11-03) N+1-free (Pitfall 7).
"""
from apps.core.viewsets import OwnedModelViewSet

from .models import Goal
from .serializers import GoalSerializer


class GoalViewSet(OwnedModelViewSet):
    queryset = Goal.objects.all()
    serializer_class = GoalSerializer

    def get_queryset(self):
        # super() FIRST (owner scoping preserved), then an N+1-free prefetch.
        return (
            super()
            .get_queryset()
            .prefetch_related("accounts", "assets", "assets__valuations")
        )
