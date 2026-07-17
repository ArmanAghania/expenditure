from django.apps import AppConfig


class DocumentsConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.documents"

    def ready(self):
        # Register the HEIC/HEIF opener BEFORE any code path calls Image.open on
        # an uploaded iPhone photo (D-05). pillow-heif's manylinux wheel bundles
        # libheif, so this needs no apt package. Then wire the post_delete S3
        # cleanup signal (mirrors apps/notifications/apps.py's ready()).
        from pillow_heif import register_heif_opener

        register_heif_opener()
        from . import signals  # noqa: F401
