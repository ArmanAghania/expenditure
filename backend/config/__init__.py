# Import celery app so shared_task decorators work project-wide
# (this is the standard Django+Celery integration pattern).
from .celery import app as celery_app

__all__ = ("celery_app",)
