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
