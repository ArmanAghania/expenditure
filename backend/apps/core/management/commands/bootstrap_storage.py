import boto3
from botocore.exceptions import ClientError
from django.conf import settings
from django.core.management.base import BaseCommand


class Command(BaseCommand):
    """Idempotently create the object-storage bucket if it doesn't exist.

    Chained into the `migrate` one-off Compose service's command (after
    `migrate --noinput`) so the SeaweedFS bucket is bootstrapped automatically on every
    cold start — closing PITFALLS.md Pitfall 9's "manual one-time README step" anti-pattern.
    Running this command twice (or against an already-bootstrapped environment) must never
    error: BucketAlreadyOwnedByYou/BucketAlreadyExists are treated as success.
    """

    help = "Idempotently create the object-storage bucket if it doesn't exist."

    def handle(self, *args, **options):
        options_dict = settings.STORAGES["default"]["OPTIONS"]
        client = boto3.client(
            "s3",
            endpoint_url=options_dict["endpoint_url"],
            aws_access_key_id=options_dict["access_key"],
            aws_secret_access_key=options_dict["secret_key"],
        )
        bucket = options_dict["bucket_name"]
        try:
            client.create_bucket(Bucket=bucket)
            self.stdout.write(self.style.SUCCESS(f"Created bucket '{bucket}'"))
        except ClientError as exc:
            code = exc.response.get("Error", {}).get("Code", "")
            if code in ("BucketAlreadyOwnedByYou", "BucketAlreadyExists"):
                self.stdout.write(f"Bucket '{bucket}' already exists, skipping")
            else:
                raise
