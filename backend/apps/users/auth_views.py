"""allauth-headless-session -> SimpleJWT bridge (01-RESEARCH.md Pattern 2).

Call `IssueJWTFromSessionView` immediately after allauth headless's browser client
(`/_allauth/browser/v1/auth/*`) reports the user as fully authenticated (session cookie
+ CSRF). This view relies on that Django session — it is NOT used for any other
endpoint, and no other `/api/*` endpoint ever accepts session auth (see
`config/settings/base.py`'s `REST_FRAMEWORK["DEFAULT_AUTHENTICATION_CLASSES"]`, which is
JWT-only). From this point forward, all `/api/*` calls use `Authorization: Bearer
<access_token>` (held in memory on the frontend, never localStorage); the refresh token
lives only in an httpOnly, `path=/api/auth/`-scoped cookie.
"""

from django.conf import settings
from rest_framework.authentication import SessionAuthentication
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenRefreshView

REFRESH_COOKIE_KWARGS = dict(
    httponly=True,
    secure=settings.AUTH_COOKIE_SECURE,
    samesite=settings.AUTH_COOKIE_SAMESITE,
    path="/api/auth/",
)


class IssueJWTFromSessionView(APIView):
    """Mint a SimpleJWT access/refresh pair from allauth's authenticated session.

    `permission_classes = [IsAuthenticated]` here reads `request.user` off the
    Django session (SessionMiddleware + AuthenticationMiddleware), not off a JWT —
    DRF falls back to its own default authentication classes only when the request
    isn't already authenticated some other way, and allauth's headless browser client
    has already populated `request.user` via the session cookie by the time this view
    runs (assuming the SPA sent it, and CSRF passed on the preceding allauth calls).
    """

    # View-scoped only (never added to REST_FRAMEWORK's global
    # DEFAULT_AUTHENTICATION_CLASSES) — this is the one deliberate exception where DRF
    # reads `request.user` off allauth's Django session rather than a JWT, since that's
    # the entire point of this bridge view. DRF's SessionAuthentication also enforces
    # its own CSRF check for session-authenticated requests, consistent with allauth's
    # browser client's existing CSRF requirements — no new CSRF exposure is introduced
    # on any other endpoint.
    authentication_classes = [SessionAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        refresh = RefreshToken.for_user(request.user)
        response = Response({"access": str(refresh.access_token)})
        response.set_cookie(
            settings.AUTH_COOKIE_REFRESH,
            str(refresh),
            max_age=int(settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"].total_seconds()),
            **REFRESH_COOKIE_KWARGS,
        )
        return response


class CookieTokenRefreshView(TokenRefreshView):
    """Reads the refresh token from the httpOnly cookie instead of the request body."""

    def post(self, request, *args, **kwargs):
        raw = request.COOKIES.get(settings.AUTH_COOKIE_REFRESH)
        if not raw:
            return Response({"detail": "No refresh cookie."}, status=401)
        serializer = self.get_serializer(data={"refresh": raw})
        try:
            serializer.is_valid(raise_exception=True)
        except (TokenError, InvalidToken):
            return Response({"detail": "Invalid or expired refresh token."}, status=401)
        data = serializer.validated_data
        response = Response({"access": data["access"]})
        if "refresh" in data:  # present because ROTATE_REFRESH_TOKENS=True
            response.set_cookie(
                settings.AUTH_COOKIE_REFRESH,
                data["refresh"],
                max_age=int(settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"].total_seconds()),
                **REFRESH_COOKIE_KWARGS,
            )
        return response


class LogoutView(APIView):
    """Blacklists the refresh token (so a stolen/reused cookie is rejected) and clears
    the cookie. Requires a valid JWT access token, consistent with every other
    `/api/*` endpoint's bearer-only auth."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        raw = request.COOKIES.get(settings.AUTH_COOKIE_REFRESH)
        if raw:
            try:
                RefreshToken(raw).blacklist()
            except (TokenError, InvalidToken):
                pass
        response = Response(status=204)
        response.delete_cookie(settings.AUTH_COOKIE_REFRESH, path="/api/auth/")
        return response
