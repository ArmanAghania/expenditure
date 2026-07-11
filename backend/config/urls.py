from django.conf import settings
from django.http import HttpResponse
from django.urls import include, path

from apps.core.admin import admin_site
from apps.users import admin as users_admin  # noqa: F401  (registers User/UserSettings against admin_site)


def healthz(request):
    """Trivial liveness check used by the backend Compose service's healthcheck."""
    return HttpResponse("ok")


urlpatterns = [
    # Mounted only at the non-default settings.ADMIN_URL path via the custom, superuser-gated
    # SuperuserAdminSite (see apps/core/admin.py) — the default admin site's urlconf is
    # never mounted anywhere in this project (per RESEARCH.md Pattern 4).
    path(settings.ADMIN_URL, admin_site.urls),
    path("healthz/", healthz, name="healthz"),
    # allauth headless's own session+CSRF endpoints (signup/login/logout/verify/reset) —
    # never routed through DRF's JWT auth (RESEARCH.md Pattern 2).
    path("_allauth/", include("allauth.headless.urls")),
    # allauth's classic (non-headless) views are also mounted per HEADLESS_ONLY=False
    # (RESEARCH.md: "keep classic allauth views too, useful during dev/admin"). No
    # frontend ever navigates here directly, but several of allauth's own internal
    # redirect targets (e.g. the mandatory-email-verification login stage) call
    # `reverse("account_email_verification_sent")` regardless of whether the request
    # came in through the headless API — that reverse() 500s with a bare
    # NoReverseMatch if these URL names don't exist anywhere in the urlconf. Headless
    # callers never see the rendered template (the JSON response is reconstructed from
    # `request.user`'s actual state, not from this redirect's body), so no
    # `templates/account/*.html` files are needed for this to work correctly.
    path("accounts/", include("allauth.urls")),
    # The session-to-SimpleJWT bridge (IssueJWTFromSessionView/CookieTokenRefreshView/
    # LogoutView) — the only endpoints under api/auth/ and the only ones ever calling
    # allauth's session cookie from within DRF.
    path("api/auth/", include("apps.users.urls")),
    path("api/", include("api.urls")),
]
