from django.conf import settings
from django.http import HttpResponse
from django.urls import include, path

from apps.core.admin import admin_site
from apps.users import admin as users_admin  # noqa: F401  (registers User/UserSettings against admin_site)


def healthz(request):
    """Trivial liveness check used by the backend Compose service's healthcheck.
    allauth/auth-bridge routes are added by Plan 01-07."""
    return HttpResponse("ok")


urlpatterns = [
    # Mounted only at the non-default settings.ADMIN_URL path via the custom, superuser-gated
    # SuperuserAdminSite (see apps/core/admin.py) — the default admin site's urlconf is
    # never mounted anywhere in this project (per RESEARCH.md Pattern 4).
    path(settings.ADMIN_URL, admin_site.urls),
    path("healthz/", healthz, name="healthz"),
    path("api/", include("api.urls")),
]
