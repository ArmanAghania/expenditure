"""Gamification API view (GAME-01/03) — the owner-scoped achievements read.

Mirrors apps/predictions/views.SpendForecastView exactly: a delegating `APIView`
(NOT an OwnedModelViewSet), so owner scoping is NOT automatic — it is enforced
INSIDE `services.achievements_payload`, which reads the caller's own streak,
points, and earned badges through `.for_user(user)` (T-12-tenant / AUTH-05). There
are no query params (user/period are derived server-side, T-12-param), and a fresh
user with no data returns a valid zero/empty payload (HTTP 200, never 500 —
T-12-500). `IsAuthenticated` gates the read (T-12-auth).
"""
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from . import services


class AchievementsView(APIView):
    """GET /api/gamification/achievements/ — the caller's own `{streak, points,
    badges}` (GAME-01/03). Owner-scoped and auth-gated; no addressable-by-id
    resource, so no IDOR surface. Deliberately NOT gated on the opt-out flag (D-05):
    it only ever returns the caller's own owner-scoped data, so keeping it computing
    lets re-enabling show uninterrupted history (Pitfall 5)."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(services.achievements_payload(request.user))
