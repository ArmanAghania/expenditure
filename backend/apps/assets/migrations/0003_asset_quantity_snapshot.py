"""AssetQuantitySnapshot append-only quantity log + backfill (D-04).

Creates the table AND seeds one snapshot per existing price-kind asset at its
`created_at.date()` with its current quantity, so a past-date holding quantity is
reconstructable from the existing assets forward. Uses the historical models
(apps.get_model) per Django migration convention; reverse is a noop (dropping the
seeded rows on a downgrade would lose the reconstruction anchor for no benefit —
the table itself is dropped by reversing the CreateModel).
"""
import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models

PRICE_KINDS = ("currency", "gold", "crypto", "tse")


def backfill_quantity_snapshots(apps, schema_editor):
    Asset = apps.get_model("assets", "Asset")
    Snap = apps.get_model("assets", "AssetQuantitySnapshot")
    rows = [
        Snap(
            owner_id=a.owner_id,
            asset_id=a.id,
            quantity=a.quantity,
            as_of_date=a.created_at.date(),
        )
        for a in Asset.objects.filter(kind__in=PRICE_KINDS, quantity__isnull=False)
    ]
    Snap.objects.bulk_create(rows)


def noop_reverse(apps, schema_editor):
    pass


class Migration(migrations.Migration):

    dependencies = [
        ('assets', '0002_gold_crypto_tse'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name='AssetQuantitySnapshot',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('quantity', models.DecimalField(decimal_places=8, max_digits=30)),
                ('as_of_date', models.DateField(db_index=True)),
                ('asset', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='quantity_snapshots', to='assets.asset')),
                ('owner', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='+', to=settings.AUTH_USER_MODEL)),
            ],
            options={
                'ordering': ['-as_of_date', '-id'],
            },
        ),
        migrations.RunPython(backfill_quantity_snapshots, noop_reverse),
    ]
