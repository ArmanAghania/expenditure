from django.http import HttpResponse
from django.urls import path


def healthz(request):
    """Trivial liveness check used by the backend Compose service's healthcheck.
    Auth/admin/api routes are added by later plans (01-04/01-05/01-07)."""
    return HttpResponse("ok")


urlpatterns = [
    path("healthz/", healthz, name="healthz"),
]
