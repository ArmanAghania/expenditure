"""Shared recurring test factories (reused by 06-04's HTTP tests).

Mirrors apps/cheques/tests/conftest.py's factory_boy style. `owner` is a
SubFactory of UserFactory; the linked_account/category SubFactories bind their
own owner to the RecurringItem's owner via SelfAttribute so a factory-built item
is never cross-owner-inconsistent. Occurrence `status` is left at the model
default ("unpaid") -- advance it via the pay service, never by setting it here.
"""
from datetime import date
from decimal import Decimal

import factory

from apps.accounting.models import Account, Category
from apps.recurring.models import Occurrence, RecurringItem
from apps.users.tests.factories import UserFactory


class AccountFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = Account

    owner = factory.SubFactory(UserFactory)
    name = factory.Sequence(lambda n: f"Account {n}")
    currency = "IRR"
    opening_balance = Decimal("0.000")


class ExpenseCategoryFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = Category

    owner = factory.SubFactory(UserFactory)
    name = factory.Sequence(lambda n: f"Bills {n}")
    category_type = "expense"


class RecurringItemFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = RecurringItem

    owner = factory.SubFactory(UserFactory)
    kind = "bill"
    name = factory.Sequence(lambda n: f"Rent {n}")
    amount = Decimal("1500.000")
    currency = "IRR"
    linked_account = factory.SubFactory(
        AccountFactory, owner=factory.SelfAttribute("..owner")
    )
    category = factory.SubFactory(
        ExpenseCategoryFactory, owner=factory.SelfAttribute("..owner")
    )
    start_date = date(2026, 7, 1)
    next_due_date = date(2026, 7, 1)


class OccurrenceFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = Occurrence

    owner = factory.SubFactory(UserFactory)
    recurring_item = factory.SubFactory(
        RecurringItemFactory, owner=factory.SelfAttribute("..owner")
    )
    period = factory.Sequence(lambda n: f"1405-{(n % 12) + 1:02d}")
    due_date = date(2026, 7, 1)
    expected_amount = Decimal("1500.000")
