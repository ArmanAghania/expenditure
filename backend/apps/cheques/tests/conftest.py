"""Shared cheque test factory (reused by 06-04's HTTP tests).

Mirrors apps/users/tests/factories.py's factory_boy style. `owner` is a
SubFactory of UserFactory; override it (e.g. ChequeFactory(owner=alice)) to bind
a cheque to an existing test user. Status is left at the model default
("pending") -- it is protected, so never set it via the factory; use the
cash/bounce/cancel transition methods (or the service) to advance it.
"""
from datetime import date
from decimal import Decimal

import factory

from apps.cheques.models import Cheque
from apps.users.tests.factories import UserFactory


class ChequeFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = Cheque

    owner = factory.SubFactory(UserFactory)
    direction = "issued"
    counterparty = factory.Sequence(lambda n: f"Counterparty {n}")
    amount = Decimal("1500.000")
    currency = "IRR"
    due_date = date(2026, 8, 1)
