"""Predictions API view (PRED-02) — the owner-scoped predicted-vs-actual read.

Mirrors apps/reporting/views.NetWorthView: a delegating `APIView` (NOT an
OwnedModelViewSet), so owner scoping is NOT automatic — it is enforced inside
`services.predicted_vs_actual`, which reads the locked snapshot + the live actual
through `.for_user(user)` (Pitfall 7 / T-11-tenant). The service returns a
wire-ready list of money strings, so `get` just delegates and wraps it.
"""
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from . import services


class SpendForecastView(APIView):
    """GET /api/predictions/current/ — the current Jalali period's per-category
    ``{predicted, actual, delta}`` (PRED-02). The period is derived server-side
    (no untrusted query param, V5 / T-11-param); `IsAuthenticated` gates the read
    (T-11-auth). Before the first monthly beat there is no snapshot for the period
    yet → the service returns an explicit empty list (HTTP 200, never 500 —
    T-11-500)."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(services.predicted_vs_actual(request.user))
