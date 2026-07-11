from django.http import HttpResponse
from django.urls import include, path


def healthz(request):
    """Trivial liveness check used by the backend Compose service's healthcheck.
    Admin/allauth/auth-bridge routes are added by later plans (01-05/01-07)."""
    return HttpResponse("ok")


urlpatterns = [
    path("healthz/", healthz, name="healthz"),
    path("api/", include("api.urls")),
]
