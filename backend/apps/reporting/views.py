"""Reporting API views (Phase 10) — owner-scoped, IsAuthenticated APIViews.

Mirrors apps/recurring/upcoming.UpcomingView: a cross-app aggregation `APIView`
(NOT an OwnedModelViewSet), so owner scoping is NOT automatic — it is enforced
inside the delegated `services.net_worth` aggregator, which calls `.for_user(user)`
on every owned leg (Pitfall 7). The service already returns a wire-ready dict of
signed decimal strings, so `get` just delegates and wraps it in a Response.
"""
from datetime import date

from django.http import HttpResponse
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from . import services
from .export import build_export_zip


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


class YearWheelView(APIView):
    """GET /api/reporting/year-wheel/ — READ-ONLY income[12]/spend[12] for the
    current Jalali year in default_currency (UISC-01/D-01), the flagship front
    page's feed. Owner scoping is NOT automatic in an APIView; it is enforced
    inside `services.year_wheel`, which calls `.for_user(request.user)` on every
    leg. Year/currency are derived server-side (no untrusted query params)."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(services.year_wheel(request.user))


class ExportView(APIView):
    """GET /api/reporting/export/ — EXPORT-01: a synchronous, owner-scoped CSV
    export as an in-memory ZIP of four per-entity CSVs (D-08). This is a data-exfil
    surface (the phase's second-highest risk), so the controls are structural:
    `IsAuthenticated` (unauth -> 401/403), every entity `.for_user(request.user)`
    inside `build_export_zip` (the ZIP holds ONLY the requester's rows, Pitfall 7),
    and hardcoded archive member names (no path traversal, V12).

    Returns a plain `django.http.HttpResponse` (NOT a DRF Response) with
    `content_type="application/zip"` and a `Content-Disposition: attachment`
    filename so the browser downloads it. Header language follows the user's
    `settings.locale` (en/fa)."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        locale = getattr(getattr(request.user, "settings", None), "locale", "en")
        data = build_export_zip(request.user, locale)
        resp = HttpResponse(data, content_type="application/zip")
        resp["Content-Disposition"] = (
            'attachment; filename="expenditure-export-%s.zip"'
            % date.today().isoformat()
        )
        return resp
