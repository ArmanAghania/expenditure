"""Reporting API views (Phase 10) — owner-scoped, IsAuthenticated APIViews.

Mirrors apps/recurring/upcoming.UpcomingView: a cross-app aggregation `APIView`
(NOT an OwnedModelViewSet), so owner scoping is NOT automatic — it is enforced
inside the delegated `services.net_worth` aggregator, which calls `.for_user(user)`
on every owned leg (Pitfall 7). The service already returns a wire-ready dict of
signed decimal strings, so `get` just delegates and wraps it in a Response.
"""
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from . import services


class NetWorthView(APIView):
    """GET /api/reporting/net-worth/ — the current owner-scoped net-worth total
    (assets − liabilities → default_currency, D-01) with a signed never-blanked
    string, a signed composition breakdown, and the aggregate stale flag (D-09)."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(services.net_worth(request.user))


class TrendView(APIView):
    """GET /api/reporting/net-worth/trend/?range=1m|3m|6m|1y|all — the owner-scoped
    historical net-worth series (NETW-02), reconstructed on demand with each date's
    AS-OF rate (D-02/D-03) so a past point is byte-stable across a later refresh.

    `range` is untrusted input and a DoS/injection boundary (V5): it is validated
    against a strict WHITELIST — an unknown value is a 400 (never a 500 and never a
    silent unbounded reconstruction). Owner scoping is NOT automatic in an APIView;
    every leg of the delegated `reconstruct_trend` is `.for_user(request.user)`."""

    permission_classes = [IsAuthenticated]

    # The whitelisted ranges (keys of services.RANGE_DELTAS). A bad value -> 400.
    ALLOWED_RANGES = frozenset({"1m", "3m", "6m", "1y", "all"})

    def get(self, request):
        range_param = request.query_params.get("range", "all")
        if range_param not in self.ALLOWED_RANGES:
            return Response({"detail": "Invalid range."}, status=400)
        return Response(services.reconstruct_trend(request.user, range_param))
