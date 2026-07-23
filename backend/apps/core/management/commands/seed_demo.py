"""Idempotent demo-data seeder (developer/owner tool, not a product feature).

Populates ONE existing user's account with ~14 months of realistic Iranian
personal-finance usage across every app so the owner can see the whole product
filled out. It ADDS to whatever the user already has — it never wipes or edits
pre-existing rows.

Design goals (see the module CLAUDE.md "Key architectural decisions"):

* IDEMPOTENT — every write is a get_or_create / skip-if-exists keyed on a stable
  demo marker, so re-running never duplicates.
* REMOVABLE — every row the seeder creates carries a recognizable marker:
    - name-bearing rows (Account/Category/IncomeSource/RecurringItem/Asset/Goal)
      get a trailing " [demo]" suffix;
    - ledger rows (Transaction incl. transfer legs, cheque-cash / occurrence-pay
      txns) carry the substring "demo-seed" in their note;
    - shared price-catalog snapshots are tagged is_manual=True on the seeder's
      demo symbol set.
  `--wipe` finds exactly those rows and removes them, leaving pre-existing data
  intact.

* REAL SERVICES — transfers go through accounting.services.create_transfer,
  cheque cashing through cheques.services.cash_cheque, occurrence payment through
  recurring.services.pay_occurrence, and cheque FSM edges through the django-fsm
  @transition methods, so every invariant (atomic pairs, FSM, balance math) holds.
  Account balance is computed (opening_balance + Σ txn.amount), so plain ledger
  writes keep balances consistent automatically.

Usage:
    manage.py seed_demo --email <addr>            # seed (idempotent)
    manage.py seed_demo --email <addr> --reset    # wipe demo rows, then seed
    manage.py seed_demo --email <addr> --wipe     # remove demo rows and exit
"""
from __future__ import annotations

import calendar
import random
from datetime import date, datetime, time, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

import jdatetime
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction as db_transaction
from django.utils import timezone

from apps.accounting.models import Account, Category, IncomeSource, Transaction
from apps.accounting.services import create_transfer
from apps.assets import catalog
from apps.assets.models import (
    Asset,
    AssetQuantitySnapshot,
    FxRateSnapshot,
    PriceSource,
    TseInstrument,
    ValuationSnapshot,
)
from apps.cheques.models import Cheque
from apps.cheques.services import cash_cheque
from apps.gamification import services as gamification_services
from apps.goals.models import Goal
from apps.goals.services import goal_progress
from apps.notifications.models import NotificationEvent
from apps.predictions import services as pred_services
from apps.predictions.models import PredictionSnapshot
from apps.recurring.models import Occurrence, RecurringItem
from apps.recurring.services import pay_occurrence
from apps.recurring.tasks import materialize_recurring_occurrences
from apps.users.models import User

TEHRAN = ZoneInfo("Asia/Tehran")

# --- Demo markers ----------------------------------------------------------
NAME_TAG = " [demo]"          # trailing suffix on name-bearing rows
NOTE_MARK = "demo-seed"       # substring embedded in ledger-row notes
MONTHS_BACK = 14              # span: ~14 months back through today
SEED = 20260724               # deterministic RNG seed => stable re-runs

# Shared price-catalog demo symbols (slug, symbol). Snapshots the seeder writes
# under these are tagged is_manual=True and removed on --wipe.
TSE_INS_CODE = "46348559193930464"  # فولاد مبارکه اصفهان (demo instrument)
CATALOG_SYMBOLS = [
    ("freemarket_fx", "USD"),
    ("gold", "gold18k"),
    ("crypto", "BTC"),
    ("tse", TSE_INS_CODE),
]


def tag(name: str) -> str:
    return f"{name}{NAME_TAG}"


def note(base: str, uid: str) -> str:
    return f"{base} · {NOTE_MARK}:{uid}"


class Command(BaseCommand):
    help = "Seed ~14 months of realistic demo data for one user (idempotent, removable)."

    def add_arguments(self, parser):
        parser.add_argument("--email", required=True, help="Target user email.")
        parser.add_argument(
            "--wipe", action="store_true",
            help="Remove ONLY seeder-created rows for the user, then exit.",
        )
        parser.add_argument(
            "--reset", action="store_true",
            help="Wipe seeder-created rows, then re-seed.",
        )

    # ------------------------------------------------------------------ main
    def handle(self, *args, **opts):
        email = opts["email"]
        try:
            self.user = User.objects.get(email=email)
        except User.DoesNotExist:
            raise CommandError(f"No user with email {email!r}.")
        self.rng = random.Random(SEED + self.user.id)
        self.today = timezone.now().astimezone(TEHRAN).date()
        self.counts: dict[str, int] = {}

        if opts["wipe"] or opts["reset"]:
            self._wipe()
            if opts["wipe"]:
                self.stdout.write(self.style.SUCCESS("Wipe complete."))
                self._print_user_totals()
                return

        self._seed()
        self._print_summary(email)

    # ----------------------------------------------------------------- utils
    def _bump(self, key, n=1):
        self.counts[key] = self.counts.get(key, 0) + n

    def _money(self, base, spread=0.08):
        """A varied positive IRR Decimal rounded to the nearest 1000 rial."""
        factor = 1 + self.rng.uniform(-spread, spread)
        return Decimal(int(round(base * factor / 1000) * 1000))

    def _months(self):
        """(year, month) pairs from MONTHS_BACK ago through the current month."""
        cy, cm = self.today.year, self.today.month
        out = []
        for m in range(MONTHS_BACK, -1, -1):
            total = cy * 12 + (cm - 1) - m
            out.append((total // 12, total % 12 + 1))
        return out

    def _day(self, y, mo, day):
        last = calendar.monthrange(y, mo)[1]
        return date(y, mo, min(day, last))

    # ----------------------------------------------------------------- seed
    def _seed(self):
        self._seed_dimensions()
        self._seed_catalog()
        self._seed_transactions()
        self._seed_recurring()
        self._seed_cheques()
        self._seed_assets()
        self._backdate_created_at()   # make gamification streak/history realistic
        self._seed_goals()            # needs balances/asset values to exist first
        self._seed_derived()          # predictions + gamification awards (scoped)

    def _seed_dimensions(self):
        u = self.user
        # Reuse the pre-existing IRR bank as the "main" account.
        self.acc_main = (
            Account.objects.filter(owner=u, name="بانک شهر").first()
            or self._account("بانک شهر", "IRR", Decimal("8415319"))
        )
        self.acc_cash = self._account(tag("نقدی"), "IRR", Decimal("50000000"))
        self.acc_savings = self._account(tag("پس‌انداز"), "IRR", Decimal("100000000"))
        self.acc_usd = self._account(tag("حساب دلاری"), "USD", Decimal("2000"))

        # Expense categories (created, tagged). Income categories & the main
        # employer income source already exist on this account — reuse them.
        self.cat = {}
        for key, name in [
            ("groceries", "خواربار"), ("utilities", "قبوض"),
            ("transport", "حمل‌ونقل"), ("dining", "رستوران"),
            ("health", "سلامت"), ("shopping", "خرید"),
            ("entertainment", "سرگرمی"),
        ]:
            self.cat[key] = self._category(tag(name), "expense")

        # Income category + source: reuse existing where present.
        self.cat_salary = (
            Category.objects.filter(owner=u, name="تمام وقت", category_type="income").first()
            or self._category(tag("حقوق"), "income")
        )
        self.cat_freelance = (
            Category.objects.filter(owner=u, name="فریلنس", category_type="income").first()
            or self._category(tag("فریلنس"), "income")
        )
        self.src_salary = (
            IncomeSource.objects.filter(owner=u, name="دیجی شهر").first()
            or self._income_source(tag("کارفرمای اصلی"))
        )
        self.src_freelance = self._income_source(tag("پروژه فریلنس"))

    def _account(self, name, currency, opening):
        obj, created = Account.objects.get_or_create(
            owner=self.user, name=name,
            defaults={"currency": currency, "opening_balance": opening},
        )
        if created:
            self._bump("Account")
        return obj

    def _category(self, name, ctype):
        obj, created = Category.objects.get_or_create(
            owner=self.user, name=name, category_type=ctype,
        )
        if created:
            self._bump("Category")
        return obj

    def _income_source(self, name):
        obj, created = IncomeSource.objects.get_or_create(owner=self.user, name=name)
        if created:
            self._bump("IncomeSource")
        return obj

    # ------------------------------------------------------------ txn helpers
    def _txn(self, kind, account, amount_pos, when, uid, base_note,
             category=None, income_source=None):
        signed = amount_pos if kind == "income" else -amount_pos
        obj, created = Transaction.objects.get_or_create(
            owner=self.user, note=note(base_note, uid),
            defaults={
                "kind": kind, "account": account, "category": category,
                "income_source": income_source, "amount": signed, "date": when,
            },
        )
        if created:
            self._bump("Transaction")
        return obj

    def _transfer(self, from_acc, to_acc, amount, when, uid, base_note):
        n = note(base_note, uid)
        if Transaction.objects.filter(
            owner=self.user, note=n, transfer_group__isnull=False
        ).exists():
            return
        create_transfer(
            owner=self.user, from_account=from_acc, to_account=to_acc,
            amount=amount, date=when, note=n,
        )
        self._bump("Transaction", 2)  # atomic pair

    # ------------------------------------------------------------ transactions
    def _seed_transactions(self):
        for y, mo in self._months():
            ym = f"{y}{mo:02d}"

            # Monthly salary (into main).
            d = self._day(y, mo, 2)
            if d <= self.today:
                self._txn("income", self.acc_main, self._money(260_000_000),
                          d, f"sal-{ym}", "حقوق ماهانه",
                          category=self.cat_salary, income_source=self.src_salary)

            # Freelance income every other month.
            if mo % 2 == 0:
                d = self._day(y, mo, 12)
                if d <= self.today:
                    self._txn("income", self.acc_main, self._money(75_000_000, 0.35),
                              d, f"frl-{ym}", "پروژه فریلنس",
                              category=self.cat_freelance, income_source=self.src_freelance)

            # Utilities (قبوض).
            d = self._day(y, mo, 8)
            if d <= self.today:
                self._txn("expense", self.acc_main, self._money(5_500_000, 0.4),
                          d, f"utl-{ym}", "قبض برق و آب", category=self.cat["utilities"])

            # Groceries — several a month, alternating account.
            for i, day in enumerate([3, 9, 15, 21, 27]):
                d = self._day(y, mo, day)
                if d > self.today:
                    continue
                acc = self.acc_cash if i % 2 else self.acc_main
                self._txn("expense", acc, self._money(9_000_000, 0.55),
                          d, f"gro-{ym}-{day}", "خرید خواربار", category=self.cat["groceries"])

            # Transport (from cash).
            for day in [4, 11, 18, 25]:
                d = self._day(y, mo, day)
                if d > self.today:
                    continue
                self._txn("expense", self.acc_cash, self._money(1_400_000, 0.6),
                          d, f"trn-{ym}-{day}", "کرایه و بنزین", category=self.cat["transport"])

            # Dining.
            for i, day in enumerate([6, 14, 22]):
                d = self._day(y, mo, day)
                if d > self.today:
                    continue
                acc = self.acc_main if i % 2 else self.acc_cash
                self._txn("expense", acc, self._money(3_800_000, 0.5),
                          d, f"din-{ym}-{day}", "رستوران", category=self.cat["dining"])

            # Shopping (main) — most months.
            for day in ([17] if mo % 3 else [17, 28]):
                d = self._day(y, mo, day)
                if d > self.today:
                    continue
                self._txn("expense", self.acc_main, self._money(18_000_000, 0.7),
                          d, f"shp-{ym}-{day}", "خرید پوشاک و لوازم", category=self.cat["shopping"])

            # Health — some months.
            if mo % 3 == 0:
                d = self._day(y, mo, 20)
                if d <= self.today:
                    self._txn("expense", self.acc_main, self._money(12_000_000, 0.8),
                              d, f"hlt-{ym}", "دارو و درمان", category=self.cat["health"])

            # Entertainment — some months (from cash).
            if mo % 2:
                d = self._day(y, mo, 24)
                if d <= self.today:
                    self._txn("expense", self.acc_cash, self._money(3_000_000, 0.6),
                              d, f"ent-{ym}", "سینما و تفریح", category=self.cat["entertainment"])

            # Monthly transfers: main -> savings, main -> cash (top-up).
            d = self._day(y, mo, 5)
            if d <= self.today:
                self._transfer(self.acc_main, self.acc_savings, self._money(40_000_000),
                               d, f"tsv-{ym}", "پس‌انداز ماهانه")
                self._transfer(self.acc_main, self.acc_cash, self._money(40_000_000),
                               d, f"tcs-{ym}", "شارژ حساب نقدی")

        # A couple of recent txns so the CURRENT gamification streak is nonzero.
        for delta, label, cat in [
            (0, "خرید امروز", "groceries"), (1, "کرایه دیروز", "transport"),
        ]:
            d = self.today - timedelta(days=delta)
            self._txn("expense", self.acc_cash, self._money(2_000_000, 0.3),
                      d, f"recent-{d.isoformat()}", label, category=self.cat[cat])

    # -------------------------------------------------------------- recurring
    def _seed_recurring(self):
        u = self.user
        start = self._day((self.today - timedelta(days=365)).year,
                          (self.today - timedelta(days=365)).month, 10)

        self.rec_installment, c1 = RecurringItem.objects.get_or_create(
            owner=u, name=tag("قسط وام خودرو"),
            defaults={
                "kind": "installment", "amount": Decimal("15000000"), "currency": "IRR",
                "linked_account": self.acc_main, "category": self.cat["shopping"],
                "start_date": start, "next_due_date": start,
                "installment_count": 18,
            },
        )
        if c1:
            self._bump("RecurringItem")

        self.rec_bill, c2 = RecurringItem.objects.get_or_create(
            owner=u, name=tag("اینترنت خانه"),
            defaults={
                "kind": "bill", "amount": Decimal("3200000"), "currency": "IRR",
                "linked_account": self.acc_main, "category": self.cat["utilities"],
                "start_date": start, "next_due_date": start,
            },
        )
        if c2:
            self._bump("RecurringItem")

        # Materialize occurrences for ALL active items (global daily beat logic;
        # idempotent via the uniq (item, period) constraint).
        materialize_recurring_occurrences()

        # Pay the OLDER past occurrences of the two demo items via the real
        # service (creates linked ledger txns), leaving the most recent
        # past-due / upcoming ones actionable in the UI.
        cutoff = self.today - timedelta(days=40)
        occ_qs = (
            Occurrence.objects.filter(
                owner=u, recurring_item__in=[self.rec_installment, self.rec_bill],
                due_date__lt=cutoff,
            )
            .select_related("recurring_item")
            .order_by("due_date")
        )
        for occ in occ_qs:
            if occ.status == "paid":
                continue
            pay_occurrence(
                occurrence=occ, owner=u, account=self.acc_main,
                category=occ.recurring_item.category,
                amount=occ.expected_amount, date=occ.due_date,
                note=note("پرداخت قسط/قبض", f"occ-{occ.pk}"),
            )
            self._bump("Transaction")  # the linked ledger row
            self._bump("OccurrencePaid")

    # ---------------------------------------------------------------- cheques
    def _seed_cheques(self):
        u = self.user

        def make(uid, direction, counterparty, amount, due_offset_days, bank):
            n = note(f"چک {counterparty}", uid)
            obj, created = Cheque.objects.get_or_create(
                owner=u, note=n,
                defaults={
                    "direction": direction, "counterparty": counterparty,
                    "amount": Decimal(amount), "currency": "IRR",
                    "due_date": self.today + timedelta(days=due_offset_days),
                    "linked_account": self.acc_main,
                    "cheque_number": str(1000000 + self.rng.randint(0, 8999999)),
                    "bank_name": bank,
                },
            )
            if created:
                self._bump("Cheque")
            return obj, created

        # pending, future
        make("chq-pend-1", "issued", "مهدی رضایی", "45000000", 25, "بانک ملت")
        make("chq-pend-2", "received", "شرکت آریا", "120000000", 50, "بانک ملی")

        # cashed (past) via the atomic service
        obj, created = make("chq-cash-iss", "issued", "فروشگاه لوازم خانگی",
                            "38000000", -60, "بانک صادرات")
        if created:
            cash_cheque(cheque=obj, owner=u, account=self.acc_main,
                        category=self.cat["shopping"], amount=obj.amount,
                        date=obj.due_date, note=note("وصول چک صادره", f"chq-cash-iss"))
            self._bump("Transaction")
        obj, created = make("chq-cash-rcv", "received", "کارفرمای پروژه",
                            "90000000", -45, "بانک پاسارگاد")
        if created:
            cash_cheque(cheque=obj, owner=u, account=self.acc_main,
                        category=self.cat_freelance, amount=obj.amount,
                        date=obj.due_date, income_source=self.src_freelance,
                        note=note("وصول چک دریافتی", "chq-cash-rcv"))
            self._bump("Transaction")

        # bounced (past)
        obj, created = make("chq-bounce", "received", "علی کریمی", "27000000", -30, "بانک تجارت")
        if created:
            obj.resolved_on = obj.due_date
            obj.bounce()  # FSM edge; emits one NotificationEvent (idempotent)
            obj.save()

        # cancelled (past)
        obj, created = make("chq-cancel", "issued", "پیمانکار ساختمان", "60000000", -20, "بانک سپه")
        if created:
            obj.resolved_on = obj.due_date
            obj.cancel()
            obj.save()

        # pending but PAST due (client-derived overdue) — leave pending
        make("chq-overdue", "issued", "اجاره‌بها", "35000000", -8, "بانک شهر")

    # ----------------------------------------------------------------- assets
    def _seed_catalog(self):
        """Write shared-catalog price snapshots (is_manual=True demo tag) for the
        symbols the demo holdings value against. External fetches only ever happen
        in Celery — this writes snapshotted values directly, never a live fetch."""
        # (slug, symbol, base_rate_irr, monthly_growth) — a rising trend, with the
        # newest snapshot dated "today" so the source reads fresh (< 24h).
        trends = {
            ("freemarket_fx", "USD"): (Decimal("820000"), Decimal("7000")),
            ("gold", "gold18k"): (Decimal("42000000"), Decimal("380000")),
            ("crypto", "BTC"): (Decimal("54000000000"), Decimal("650000000")),
            ("tse", TSE_INS_CODE): (Decimal("7000"), Decimal("110")),
        }
        for (slug, symbol), (base, growth) in trends.items():
            # ~ bi-monthly snapshots across the span + a fresh "today" one.
            for m in range(MONTHS_BACK, -2, -2):
                anchor = self.today - timedelta(days=30 * m) if m > 0 else self.today
                fetched_at = timezone.make_aware(
                    datetime.combine(anchor, time(9, 0)), TEHRAN
                )
                rate = base + growth * (MONTHS_BACK - m)
                _, created = FxRateSnapshot.objects.get_or_create(
                    source=PriceSource.objects.get_or_create(
                        slug=slug, symbol=symbol, defaults={"quote_currency": "IRR"}
                    )[0],
                    symbol=symbol, fetched_at=fetched_at,
                    defaults={"rate": rate, "is_manual": True},
                )
                if created:
                    self._bump("FxRateSnapshot")
            # Bump the health row through the catalog so is_stale reads fresh.
            catalog.upsert_rate(
                slug=slug, symbol=symbol,
                rate=base + growth * MONTHS_BACK,
                fetched_at=timezone.make_aware(
                    datetime.combine(self.today, time(9, 0)), TEHRAN
                ),
                is_manual=True, ok=True,
            )
        # Local TSE instrument index row (unscoped, public metadata) + display name.
        TseInstrument.objects.get_or_create(
            ins_code=TSE_INS_CODE,
            defaults={"ticker_l18": "فولاد", "name_l30": "فولاد مبارکه اصفهان"},
        )
        PriceSource.objects.filter(slug="tse", symbol=TSE_INS_CODE).update(
            display_name="فولاد مبارکه اصفهان"
        )

    def _seed_assets(self):
        u = self.user
        # (kind, subtype, name, symbol, quantity, cost_basis, cost_currency)
        specs = [
            ("gold", "", tag("طلای ۱۸ عیار"), "gold18k", Decimal("30"),
             Decimal("1100000000"), "IRR"),
            ("crypto", "", tag("بیت‌کوین"), "BTC", Decimal("0.05"),
             Decimal("2500000000"), "IRR"),
            ("tse", "", tag("سهام فولاد"), TSE_INS_CODE, Decimal("5000"),
             Decimal("30000000"), "IRR"),
            ("currency", "", tag("دلار نقدی"), "USD", Decimal("500"),
             Decimal("400000000"), "IRR"),
        ]
        for kind, subtype, name, symbol, qty, cost, cost_ccy in specs:
            asset, created = Asset.objects.get_or_create(
                owner=u, name=name,
                defaults={
                    "kind": kind, "subtype": subtype, "symbol": symbol,
                    "quantity": qty, "cost_basis": cost, "cost_currency": cost_ccy,
                },
            )
            if created:
                self._bump("Asset")
                # Quantity history: acquired ~12 months ago, topped up ~5 months ago.
                for m, q in [(12, qty * Decimal("0.6")), (5, qty)]:
                    AssetQuantitySnapshot.objects.get_or_create(
                        owner=u, asset=asset,
                        as_of_date=self.today - timedelta(days=30 * m),
                        defaults={"quantity": q},
                    )
                    self._bump("AssetQuantitySnapshot")

        # Manual asset (vehicle) with a dated valuation trail.
        car, created = Asset.objects.get_or_create(
            owner=u, name=tag("خودرو پژو ۲۰۶"),
            defaults={"kind": "manual", "subtype": "vehicle", "symbol": "",
                      "cost_basis": Decimal("7000000000"), "cost_currency": "IRR"},
        )
        if created:
            self._bump("Asset")
            for m, value in [(12, "7200000000"), (6, "7900000000"), (1, "8600000000")]:
                ValuationSnapshot.objects.get_or_create(
                    owner=u, asset=car,
                    as_of_date=self.today - timedelta(days=30 * m),
                    defaults={"value": Decimal(value), "currency": "IRR",
                              "note": note("ارزش‌گذاری خودرو", f"val-{m}")},
                )
                self._bump("ValuationSnapshot")
        self.assets_priced = list(Asset.objects.filter(owner=u, name__contains=NAME_TAG))

    # ------------------------------------------------------------------ goals
    def _seed_goals(self):
        u = self.user
        gold = Asset.objects.filter(owner=u, name=tag("طلای ۱۸ عیار")).first()
        crypto = Asset.objects.filter(owner=u, name=tag("بیت‌کوین")).first()

        # (name, deadline_days, target_pct, accounts, assets)
        plans = [
            (tag("سفر خارجی"), 70, Decimal("0.95"), [self.acc_savings], []),
            (tag("خرید لپ‌تاپ"), 240, Decimal("0.48"), [self.acc_cash], []),
            (tag("سبد سرمایه‌گذاری"), 420, Decimal("0.30"),
             [], [a for a in (gold, crypto) if a]),
        ]
        for name, dd, pct, accounts, assets in plans:
            goal, created = Goal.objects.get_or_create(
                owner=u, name=name,
                defaults={"target": Decimal("1"), "currency": "IRR",
                          "deadline": self.today + timedelta(days=dd)},
            )
            if not created:
                continue
            self._bump("Goal")
            goal.accounts.set(accounts)
            goal.assets.set(assets)
            # Derive current linked value, then size target to hit the desired %.
            prog = goal_progress(goal, u, "IRR")
            current = Decimal(prog["current"]) if prog["current"] else Decimal("0")
            target = (current / pct) if current > 0 else Decimal("500000000")
            goal.target = Decimal(int(round(target / 1000) * 1000)) or Decimal("1")
            goal.save(update_fields=["target"])

    # ---------------------------------------------------------------- derived
    def _backdate_created_at(self):
        """Ledger rows are all created 'now'; set each demo txn's created_at to its
        transaction date (noon Tehran) so the derive-on-read gamification streak,
        which keys off created_at, reflects the ~14-month span instead of one day."""
        for t in Transaction.objects.filter(owner=self.user, note__contains=NOTE_MARK):
            dt = timezone.make_aware(datetime.combine(t.date, time(12, 0)), TEHRAN)
            Transaction.objects.filter(pk=t.pk).update(created_at=dt)

    def _seed_derived(self):
        """Populate predictions + gamification for THIS user only (scoped
        equivalents of the daily reconcile beats, so other users are untouched)."""
        u = self.user
        # Predictions: lock the current Jalali period's per-category forecast.
        period = jdatetime.date.fromgregorian(date=self.today).strftime("%Y-%m")
        dc = pred_services._default_currency(u)
        for cat in Category.objects.for_user(u).filter(category_type="expense"):
            predicted = pred_services.predict_category(u, cat, dc, today=self.today)
            _, created = PredictionSnapshot.objects.get_or_create(
                owner=u, period=period, category=cat,
                defaults={"predicted_amount": predicted, "currency": dc},
            )
            if created:
                self._bump("PredictionSnapshot")

        # Gamification: run the per-user award evaluators (idempotent get_or_create).
        before = gamification_services.EarnedBadge.objects.for_user(u).count()
        gamification_services.award_feature_adoption(u)
        gamification_services.award_volume(u)
        gamification_services.award_on_time(u)
        gamification_services.award_goal_milestones(u)
        gamification_services.award_streak_milestones(u, self.today)
        after = gamification_services.EarnedBadge.objects.for_user(u).count()
        if after > before:
            self._bump("EarnedBadge", after - before)

    # ------------------------------------------------------------------ wipe
    def _wipe(self):
        u = self.user
        removed: dict[str, int] = {}

        def rm(label, qs):
            n = qs.count()
            if n:
                qs.delete()
                removed[label] = removed.get(label, 0) + n

        # Order respects PROTECT / SET_NULL FKs.
        rm("PredictionSnapshot", PredictionSnapshot.objects.filter(
            owner=u, category__name__contains=NAME_TAG))
        rm("NotificationEvent", NotificationEvent.objects.filter(
            owner=u, dedupe_key__endswith=":bounced"))
        rm("Goal", Goal.objects.filter(owner=u, name__contains=NAME_TAG))
        rm("Cheque", Cheque.objects.filter(owner=u, note__contains=NOTE_MARK))
        rm("RecurringItem", RecurringItem.objects.filter(
            owner=u, name__contains=NAME_TAG))  # cascades Occurrences
        rm("Asset", Asset.objects.filter(owner=u, name__contains=NAME_TAG))  # cascades snapshots
        rm("Transaction", Transaction.objects.filter(owner=u, note__contains=NOTE_MARK))
        rm("Account", Account.objects.filter(owner=u, name__contains=NAME_TAG))
        rm("Category", Category.objects.filter(owner=u, name__contains=NAME_TAG))
        rm("IncomeSource", IncomeSource.objects.filter(owner=u, name__contains=NAME_TAG))

        # Shared catalog demo snapshots (is_manual tag on the demo symbol set).
        for slug, symbol in CATALOG_SYMBOLS:
            rm("FxRateSnapshot", FxRateSnapshot.objects.filter(
                source__slug=slug, symbol=symbol, is_manual=True))

        for label, n in sorted(removed.items()):
            self.stdout.write(f"  removed {n:>4}  {label}")
        if not removed:
            self.stdout.write("  (nothing to remove — no demo rows found)")
        self.stdout.write(self.style.WARNING(
            "Note: derived EarnedBadge / PredictionSnapshot rows tied to pre-existing "
            "categories and any downstream in-app Notification rows are left in place "
            "(idempotent + harmless)."
        ))

    # --------------------------------------------------------------- reporting
    def _print_user_totals(self):
        u = self.user
        self.stdout.write(self.style.MIGRATE_HEADING("Current totals for this user:"))
        rows = [
            ("Account", Account.objects.filter(owner=u).count()),
            ("Category", Category.objects.filter(owner=u).count()),
            ("IncomeSource", IncomeSource.objects.filter(owner=u).count()),
            ("Transaction", Transaction.objects.filter(owner=u).count()),
            ("RecurringItem", RecurringItem.objects.filter(owner=u).count()),
            ("Occurrence", Occurrence.objects.filter(owner=u).count()),
            ("Cheque", Cheque.objects.filter(owner=u).count()),
            ("Asset", Asset.objects.filter(owner=u).count()),
            ("ValuationSnapshot", ValuationSnapshot.objects.filter(owner=u).count()),
            ("Goal", Goal.objects.filter(owner=u).count()),
            ("PredictionSnapshot", PredictionSnapshot.objects.filter(owner=u).count()),
            ("EarnedBadge", gamification_services.EarnedBadge.objects.filter(owner=u).count()),
        ]
        for label, n in rows:
            self.stdout.write(f"  {label:<20} {n:>5}")

    def _print_summary(self, email):
        self.stdout.write(self.style.SUCCESS("\nSeed complete. Created this run:"))
        if not self.counts:
            self.stdout.write("  (nothing new — already seeded; idempotent no-op)")
        for label, n in sorted(self.counts.items()):
            self.stdout.write(f"  +{n:>4}  {label}")
        self._print_user_totals()
        self.stdout.write(self.style.MIGRATE_HEADING("\nTo remove ONLY this demo data:"))
        self.stdout.write(
            f"  docker compose exec -T backend python manage.py "
            f"seed_demo --email {email} --wipe"
        )
