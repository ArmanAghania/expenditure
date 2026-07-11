"""allauth-session-to-SimpleJWT bridge routes, mounted at `api/auth/` by
`config/urls.py`. Never includes anything from `allauth.headless.urls` — that's
mounted separately at `_allauth/` (see config/urls.py) since it belongs to allauth's
own session+CSRF auth, not to this app's JWT bridge.
"""

from django.urls import path

from .auth_views import CookieTokenRefreshView, IssueJWTFromSessionView, LogoutView

urlpatterns = [
    path("token/", IssueJWTFromSessionView.as_view(), name="auth-token"),
    path("token/refresh/", CookieTokenRefreshView.as_view(), name="auth-token-refresh"),
    path("logout/", LogoutView.as_view(), name="auth-logout"),
]
