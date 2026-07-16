# Phase 6: Cheques & Recurring Bills/Installments - Pattern Map

**Mapped:** 2026-07-17
**Files analyzed:** ~40 new/modified files across two new backend apps (`apps.cheques`, `apps.recurring`), three cross-app backend edits, and ~14 frontend files
**Analogs found:** strong analog for ~30 / genuinely novel (route to RESEARCH/UI-SPEC) for 6

> Read this with 06-RESEARCH.md open. RESEARCH already contains verified code excerpts for every genuinely novel piece (FSM wiring, the atomic cross-app service, Jalali cadence, the reminder scan, the message-registry additions). This map's job is to point each new file at its closest *existing repo* analog and quote the exact lines to copy, and to flag — loudly — the six pieces that have NO analog and must follow RESEARCH/UI-SPEC verbatim instead of forcing a shape.

---

## File Classification

### Backend — `apps.cheques`

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `apps/cheques/models.py` | model | CRUD + FSM state machine | `apps/accounting/models.py` (OwnedModel shape, docstrings, Decimal, choices) | role-match (FSM part novel) |
| `apps/cheques/serializers.py` | serializer | request-response | `apps/accounting/serializers.py` `TransactionSerializer` | exact |
| `apps/cheques/services.py` | service | transform (cross-app atomic write) | `apps/accounting/services.py` `create_transfer` | role-match (cross-app novel) |
| `apps/cheques/viewsets.py` | controller | request-response + FSM transitions | `apps/accounting/viewsets.py` `TransactionViewSet`/`TransferViewSet` | role-match (`@action`→409 novel) |
| `apps/cheques/filters.py` | config | request-response | `apps/accounting/filters.py` `TransactionFilterSet` | exact |
| `apps/cheques/admin.py` | config | CRUD | `apps/accounting/admin.py` | exact |
| `apps/cheques/apps.py`, `__init__.py`, `migrations/` | config | — | `apps/accounting/*` scaffolding | exact |
| `apps/cheques/tests/test_isolation.py` | test | request-response | `apps/accounting/tests/test_transaction_isolation.py` | exact |
| `apps/cheques/tests/test_fsm.py`, `test_cash_service.py`, `test_cheque_crud.py`, `conftest.py` | test | — | `apps/accounting/tests/*` + RESEARCH Test Map | role-match |

### Backend — `apps.recurring`

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `apps/recurring/models.py` | model | CRUD | `apps/accounting/models.py` (`Account`, `Transaction`) + RESEARCH Data Model | exact |
| `apps/recurring/serializers.py` | serializer | request-response | `apps/accounting/serializers.py` | exact |
| `apps/recurring/services.py` | service | transform (cross-app atomic write) | `apps/accounting/services.py` `create_transfer` | role-match |
| `apps/recurring/viewsets.py` | controller | request-response + read-only aggregation | `apps/accounting/viewsets.py` (CRUD + `summary` `@action`) | role-match (`UpcomingView` novel) |
| `apps/recurring/filters.py` | config | request-response | `apps/accounting/filters.py` | exact |
| `apps/recurring/admin.py` | config | CRUD | `apps/accounting/admin.py` | exact |
| `apps/recurring/tasks.py` | service | batch / event-driven (Celery beat) | `apps/notifications/tasks.py` (task shape, `get_or_create` dedupe) | role-match (cadence + scan novel) |
| `apps/recurring/tests/*` | test | — | `apps/accounting/tests/*` + RESEARCH Test Map | role-match |

### Backend — cross-app edits (additive)

| Modified File | Role | Change | Analog |
|---------------|------|--------|--------|
| `apps/notifications/messages.py` | config | add 7 `event_type` entries to `MESSAGES` (en+fa) + `LINKS` | its own existing `"test"` entry (lines 36-59) |
| `backend/config/settings/base.py` | config | 2 `INSTALLED_APPS` + 2 `CELERY_BEAT_SCHEDULE` entries + `CELERY_TIMEZONE` | lines 42-43, 249-254 |
| `backend/api/urls.py` | route | register `cheques`/`recurring-items`/`occurrences` + `upcoming/` literal path | lines 31-36, 44-67 |
| `backend/requirements/base.txt` | config | add `django-fsm-2==4.2.4` | RESEARCH Standard Stack |

### Frontend

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `features/cheques/ChequesPage.tsx` | component | request-response | `features/accounts/AccountsPage.tsx` + `features/transactions/TransactionsPage.tsx` | role-match (Tabs novel) |
| `features/cheques/AddChequeDialog.tsx` | component | request-response | `features/transactions/AddTransactionDialog.tsx` | exact |
| `features/cheques/*ConfirmDialog` (bounce/cancel) | component | request-response | inline `Dialog` in `AccountsPage.tsx` | role-match |
| `features/recurring/RecurringPage.tsx` | component | request-response | `AccountsPage.tsx`/`TransactionsPage.tsx` | role-match (Accordion novel) |
| `features/recurring/AddRecurringDialog.tsx` | component | request-response | `AddTransactionDialog.tsx` | exact |
| `features/dashboard/UpcomingDuePage.tsx` | component | request-response (cross-app read) | — | **no analog** |
| `features/shared/MarkCashedPaidDialog.tsx` | component | request-response (posts to transition endpoint) | `AddTransactionDialog.tsx` | role-match |
| `lib/api/useCheques.ts` | hook/store | CRUD + mutations | `lib/api/useTransactions.ts` | exact |
| `lib/api/useRecurring.ts` | hook/store | CRUD + mutations | `lib/api/useTransactions.ts` | exact |
| `lib/api/useUpcoming.ts` | hook/store | request-response (read) | `lib/api/useAccounts.ts` (simple `useQuery`) | role-match |
| `i18n/locales/{en,fa}/cheques.json` `recurring.json` `dashboard.json` | config | — | `i18n/locales/en/transactions.json` | exact |
| `app/Router.tsx` | route | — | itself (lines 33-40) | exact |
| `app/AppBar.tsx` | component | — | itself (lines 42-60) | exact |
| `i18n/locales/{en,fa}/common.json` | config | nav additions | itself | exact |

---

## Pattern Assignments

### `apps/cheques/models.py` (model, CRUD + FSM)

**Analog:** `apps/accounting/models.py` (OwnedModel subclass shape) — but the FSM parts have **no analog** (see Novel Piece 1).

**OwnedModel + decision-citing docstring + Decimal + module-level choices** — copy this shape (`apps/accounting/models.py` lines 1-40):
```python
from django.db import models
from apps.core.models import OwnedModel
from apps.users.models import CURRENCY_CHOICES

CATEGORY_TYPE_CHOICES = [("expense", "Expense"), ("income", "Income")]  # module-level X_CHOICES convention

class Account(OwnedModel):
    """<docstring citing the D-xx / PITFALL that mandates the shape>"""
    name = models.CharField(max_length=100)
    currency = models.CharField(max_length=10, choices=CURRENCY_CHOICES)
    opening_balance = models.DecimalField(max_digits=20, decimal_places=3)  # never FloatField (Pitfall 1)
    class Meta:
        ordering = ["name"]   # explicit ordering closes Phase-1 deferred UnorderedObjectListWarning
```
Apply: money is `DecimalField(max_digits=20, decimal_places=3)`; `currency` reuses `CURRENCY_CHOICES` (imported exactly as line 4); due dates are `DateField(db_index=True)` (never `DateTimeField` — see `Transaction.date` line 114); every model gets an explicit `Meta.ordering` and a docstring citing D-04/D-05. RESEARCH §Data Model (lines 112-207) already gives the full field list for `Cheque`, `RecurringItem`, `Occurrence` — copy those verbatim.

**Back-link OneToOne to the ledger row** — pattern from `Transaction`'s FK style (`apps/accounting/models.py` lines 95-111, `on_delete=PROTECT`); RESEARCH resolved `cheque.transaction`/`occurrence.transaction` as `OneToOneField(... on_delete=SET_NULL, null=True, blank=True)` (RESEARCH lines 144-147, 192-194).

**Occurrence idempotency constraint** — `UniqueConstraint(fields=["recurring_item","period"])`, same `constraints=[...]` style as `Transaction.Meta` (`apps/accounting/models.py` lines 125-135).

> The `FSMField` + `@transition` methods (`cash`/`bounce`/`cancel`) are **Novel Piece 1** — follow RESEARCH Pattern 1 (lines 302-343), NOT any repo file.

---

### `apps/cheques/serializers.py` (serializer, request-response)

**Analog:** `apps/accounting/serializers.py` `TransactionSerializer` (lines 69-195) — exact.

**Scoped FKs + read-only owner/timestamps** (lines 83-118):
```python
account = OwnedPrimaryKeyRelatedField(queryset=Account.objects.all())
category = OwnedPrimaryKeyRelatedField(queryset=Category.objects.all(), required=False, allow_null=True)
income_source = OwnedPrimaryKeyRelatedField(queryset=IncomeSource.objects.all(), required=False, allow_null=True)
class Meta:
    model = Transaction
    fields = [...]
    read_only_fields = ["owner", "transfer_group", "created_at", "updated_at"]
```
Apply: every FK on `ChequeSerializer` (`linked_account`) and on the confirmed-payment serializer (`account`, `category`, `income_source`) uses `OwnedPrimaryKeyRelatedField` (Pitfall 2). **`status` and `transaction` are read-only** — RESEARCH Code Examples lines 690-699 gives the exact `ChequeSerializer` (`status = serializers.CharField(read_only=True)` + `read_only_fields = ["owner","status","transaction",...]`). This is what keeps `protected=True` honest across the wire.

**Cross-field validate + immutable-field defense** — `validate()` (lines 120-187) and `update()` popping the immutable field (lines 189-195) are the template for a `ConfirmedTxnSerializer.validate` that requires `income_source` for received cheques (RESEARCH Pitfall 3, lines 650-653) and for `direction`/`kind` immutability on edit.

**Plain (non-Model) serializer for the confirmed transition payload** — `TransferSerializer` (lines 198-241) is the exact template: a `serializers.Serializer` (not `ModelSerializer`) whose `validated_data` is handed to a service. The `cash`/`pay` confirmed payload serializer copies this — `DecimalField(max_digits=20, decimal_places=3, min_value=Decimal("0.001"))` for amount (line 218-220), `serializers.DateField()` for the due date (line 221, **not** `JalaliDateField` — the frontend sends Gregorian ISO; RESEARCH lines 620-621).

---

### `apps/cheques/services.py` + `apps/recurring/services.py` (service, cross-app atomic write)

**Analog:** `apps/accounting/services.py` `create_transfer` (lines 28-51) — copy the `@transaction.atomic` + keyword-only + `.for_user()` **style**; but this is partly **Novel Piece 2** (cross-app write into `accounting`).

**The atomic style to copy** (lines 28-51):
```python
from django.db import transaction
from .models import Transaction

@transaction.atomic
def create_transfer(*, owner, from_account, to_account, amount, date, note=""):
    """Both legs or neither -- any exception rolls back. amount validated upstream."""
    group = uuid.uuid4()
    out_leg = Transaction.objects.create(owner=owner, kind="transfer", account=from_account, amount=-amount, ...)
    in_leg = Transaction.objects.create(owner=owner, kind="transfer", account=to_account, amount=amount, ...)
    return out_leg, in_leg
```
Copy: `@transaction.atomic` decorator, keyword-only signature (`*, owner, ...`), module docstring citing the D-xx and the "both or neither" invariant, `Transaction.objects.for_user(owner)` for any reads (services.py lines 62-66), inputs trusted (validation upstream in the serializer — lines 18-20).

**What is NOVEL here (Novel Piece 2, follow RESEARCH Pattern 3 lines 383-418, NOT create_transfer):**
- There is **NO generic `create_transaction` service** in the repo (RESEARCH lines 385, 602). `cash_cheque`/`pay_occurrence` create the `Transaction` **directly** via `Transaction.objects.create(...)`, importing from `apps.accounting.models`.
- Sign derives from direction/kind: issued cheque → expense → negative; received cheque → income → positive (RESEARCH lines 400-407). Mirror `TransactionSerializer.validate`'s sign rule (`apps/accounting/serializers.py` line 171).
- The service sets `cheque.transaction = txn`, then calls `cheque.cash()` (FSM guard), then `cheque.save()` — all inside the atomic block (RESEARCH lines 408-411). A mid-block raise must leave zero orphan rows (the load-bearing atomicity test, RESEARCH lines 753-754).
- Received-cheque income requires a non-null `income_source` in the payload (RESEARCH Pitfall 3, lines 650-653) — the service bypasses the serializer, so the DB will accept a null and corrupt income-by-source reports.

---

### `apps/cheques/viewsets.py` (controller, request-response + FSM transitions)

**Analog:** `apps/accounting/viewsets.py` — `TransactionViewSet` for CRUD (lines 88-123) and `@action` (lines 124-166); `TransferViewSet` for service-delegating endpoints (lines 169-220).

**Zero-override CRUD viewset** (`IncomeSourceViewSet`, lines 83-85):
```python
class IncomeSourceViewSet(ProtectedErrorDestroyMixin, OwnedModelViewSet):
    queryset = IncomeSource.objects.all()
    serializer_class = IncomeSourceSerializer
```
`RecurringItemViewSet` and the base `ChequeViewSet`/`OccurrenceViewSet` are this exact 3-line shape (add `filter_backends = [DjangoFilterBackend]` + `filterset_class` per `TransactionViewSet` lines 91-92).

**`@action` delegating to a service + mapping domain errors** — `summary` (lines 124-166) and `TransferViewSet.partial_update` (lines 195-212) show the `serializer.is_valid(raise_exception=True)` → `services.X(owner=request.user, **serializer.validated_data)` → `Response(...)` flow, and the `except Transaction.DoesNotExist: raise NotFound` domain-error mapping.

**Read-only aggregation `@action`** — `summary` (lines 124-166) is the template for `RecurringItemViewSet`'s occurrence rollups; the `UpcomingView` cross-app dashboard endpoint is **Novel Piece 5**.

> The per-transition `@action` (`cash`/`bounce`/`cancel`) catching `TransitionNotAllowed` → **409** is **Novel Piece 1** — follow RESEARCH Pattern 2 (lines 344-381) and Code Examples (lines 672-687), NOT `summary`.

---

### `apps/cheques/filters.py` + `apps/recurring/filters.py` (config)

**Analog:** `apps/accounting/filters.py` `TransactionFilterSet` (lines 20-40) — exact.
```python
class TransactionFilterSet(filters.FilterSet):
    kind = filters.ChoiceFilter(choices=TRANSACTION_KIND_CHOICES)
    account = filters.NumberFilter(field_name="account_id")
    class Meta:
        model = Transaction
        fields = []
```
Apply: `ChoiceFilter(choices=DIRECTION_CHOICES/CHEQUE_STATUS_CHOICES/KIND_CHOICES)` for direction/status/kind; `Meta.fields = []` with explicit declared filters.

---

### `apps/cheques/admin.py` + `apps/recurring/admin.py` (config)

**Analog:** `apps/accounting/admin.py` (whole file, 33 lines) — exact.
```python
from apps.core.admin import OwnedModelAdmin, admin_site
from .models import ...

class TransactionAdmin(OwnedModelAdmin):
    list_display = ("kind", "account", "category", "income_source", "amount", "date")
    list_filter = ("kind",)
    owner_scoped_fk_fields = ("account", "category", "income_source")

admin_site.register(Transaction, TransactionAdmin)
```
Apply: register on `admin_site` (the superuser-gated site, NOT the default admin — `apps/core/admin.py` lines 5-18), inherit `OwnedModelAdmin`, declare `owner_scoped_fk_fields` for every owner-scoped FK (`linked_account`, `transaction` on Cheque; `recurring_item`, `linked_account`, `category`, `transaction` on the recurring models) — this is mandatory per `OwnedModelAdmin`'s docstring (`apps/core/admin.py` lines 21-32).

---

### `apps/cheques/tests/test_isolation.py` (test)

**Analog:** `apps/accounting/tests/test_transaction_isolation.py` (whole file) — exact template. This two-user isolation test is a **non-negotiable project rule** (RESEARCH lines 761, Pitfall 7).

Copy: `setup_method` creating Alice + Bob rows (lines 36-76); guessed-ID → **404-not-403** for list/retrieve/update/delete (lines 85-108); cross-owner FK on create/update → **400** "object does not exist" (lines 113-169); ORM `for_user` exclusion (lines 173-176). **Extend** for FSM: a cross-owner `POST /api/cheques/{bob_id}/cash/` must 404 (RESEARCH Test Map line 735). Test framework: pytest + `APIClient.force_authenticate` (RESEARCH lines 716-724).

---

### `apps/recurring/tasks.py` (service, Celery beat — batch/event-driven)

**Analog:** `apps/notifications/tasks.py` — copy the `@shared_task` shape, module docstring citing patterns/pitfalls, `get_or_create` dedupe idiom, and the `.for_user(user)` re-scoping-in-task rule. The cadence + scan logic themselves are **Novel Pieces 3 & 4**.

**`@shared_task` + `get_or_create` dedupe** — `_log_once` (lines 48-58) and `dispatch_notification` (lines 61-107) are the idempotency template:
```python
@shared_task(bind=True, max_retries=3, retry_backoff=True)
def dispatch_notification(self, event_id):
    """event_id originates server-side ... ownership re-derived from the row (OwnedModel task convention)."""
    ...
    NotificationDeliveryLog.objects.get_or_create(event=event, channel=channel, status=status, defaults={"owner": event.owner, ...})
```
Apply: `materialize_recurring_occurrences` uses `Occurrence.objects.get_or_create(recurring_item=item, period=period, defaults={...})` keyed on the `(recurring_item, period)` UniqueConstraint (RESEARCH lines 462-484); `dispatch_due_reminders` uses `NotificationEvent.objects.get_or_create(owner=user, dedupe_key=..., defaults={...})` (RESEARCH lines 524-533). Both tasks re-scope owned data via `.for_user(user)` per the OwnedModel Celery convention (`apps/core/models.py` lines 35-41).

**Producer contract — create a `NotificationEvent`, nothing else.** The scan NEVER imports `EmailChannel`/`TelegramChannel` (locked boundary; RESEARCH lines 421-422). `post_save` already queues dispatch on commit (RESEARCH line 600). Use `get_or_create` (not `create`) — a duplicate `dedupe_key` on `create` raises `IntegrityError` (RESEARCH Pitfall 2, lines 645-648).

> `next_jalali_month` (Jalali-month stepping via `jdatetime`, D-11) is **Novel Piece 3** — follow RESEARCH Cadence § (lines 436-456). The `dispatch_due_reminders` `_stage_for` escalation + `dedupe_key` construction is **Novel Piece 4** — follow RESEARCH Reminders § (lines 495-559).

---

### `lib/api/useCheques.ts` + `lib/api/useRecurring.ts` (hook)

**Analog:** `lib/api/useTransactions.ts` (whole file) — exact.

**Typed payloads with money-as-string discipline + query-key families + `invalidateLedger`** (lines 99-152):
```ts
function invalidateLedger(queryClient: QueryClient) {
  queryClient.invalidateQueries({ queryKey: ["transactions"] });
  queryClient.invalidateQueries({ queryKey: ["accounts"] });   // Pitfall 8: mutations move balances
}
export function useCreateTransaction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload) => { const res = await apiFetch(TRANSACTIONS_PATH, {method:"POST", body: JSON.stringify(payload)}); if (!res.ok) throw new Error(...); return res.json(); },
    onSuccess: () => invalidateLedger(queryClient),
  });
}
```
Apply: amounts typed `string` with a "never parse to Number" comment (lines 22, 37-38); dates `"YYYY-MM-DD"` Gregorian on the wire (line 24). **The mark-cashed/mark-paid mutations MUST invalidate `["accounts"]` AND `["transactions"]` AND the cheque/recurring/upcoming keys** (RESEARCH Pitfall 6, lines 665-668; UI-SPEC §5) — the cash/pay creates a ledger Transaction that moves balances. For the 409 `invalid_transition` surfacing (UI-SPEC §3c/§5), use `apiMutationError` and inspect `err.body` exactly like the transfer mutations do (lines 194, 213) + the dialog's catch (`AddTransactionDialog.tsx` lines 301-312).

**Simple read hook (paginate-through)** — `lib/api/useAccounts.ts` `useAccountsQuery` (lines 29-47) is the analog for `useUpcoming.ts` (single `useQuery`, follow `next` until exhausted).

---

### `features/cheques/AddChequeDialog.tsx` + `features/recurring/AddRecurringDialog.tsx` + `features/shared/MarkCashedPaidDialog.tsx` (component)

**Analog:** `features/transactions/AddTransactionDialog.tsx` (whole file) — exact for the add/edit dialogs; role-match for the mark-cashed/paid confirm dialog (reuses conventions, posts to a different endpoint).

Copy verbatim:
- **RHF + dirty-gating**: `useForm` with `formState: { isDirty, errors }` (lines 120-128); `primaryDisabled = isEditMode ? !isDirty || !requiredValid : !requiredValid` (line 249).
- **Currency-aware amount input**: `dir="ltr"` + `inputMode="decimal"`, `toEnglishDigits` normalization on change, `amountPatternFor(currencyCode,"unsigned")` validation, currency `endAdornment` wrapped in `<bdi>` (lines 478-511, 229-236).
- **Date picker at the calendar boundary**: `useCalendarConfig(calendarPref)`, `<DatePicker calendar locale value onChange />`, `dateObjectToApi(values.date)` at submit, `apiToDateObject(...)` for prefill (lines 99-103, 522-542, 265).
- **ToggleButtonGroup for a mode that's disabled in edit**: direction (issued/received) and kind (bill/installment) copy the `kind` toggle `disabled={isEditMode}` (lines 328-345, 336) — RESEARCH/UI-SPEC: direction/kind are immutable after create.
- **Prefill-on-open effect + submit try/catch mapping server codes**: lines 133-171 (prefill) and 262-314 (submit + `setError` from `err.body`).

**MarkCashedPaidDialog specifics (D-02/D-12, UI-SPEC §5):** reuses the field layout above but is a **distinct component** — it POSTs the confirmed payload to `POST /api/cheques/{id}/cash/` or `POST /api/occurrences/{id}/pay/` (via the `useCheques`/`useRecurring` transition mutation), **never** `/api/transactions/`. Received-cheque variant shows the income-source picker + inline-create (mirror `AddTransactionDialog`'s `income_source` Controller, lines 455-476). The income/expense field matrix is in UI-SPEC §5 (the table at lines 269-276).

---

### `features/cheques/ChequesPage.tsx` + `features/recurring/RecurringPage.tsx` (component)

**Analog:** `features/accounts/AccountsPage.tsx` (lines 1-70) + `features/transactions/TransactionsPage.tsx` — role-match. The `Tabs` (Cheques) and `Accordion` (Recurring) are **Novel Piece 6**.

Copy the feature-screen skeleton (`AccountsPage.tsx` lines 1-70):
- `Container` + `Paper` layout, `useTranslation(["<ns>","common"])`, `useLocale()`, list/mutation hooks, `Snackbar` state machine (`SnackbarKind`/`SnackbarState`, lines 32-33), dialog open/edit state (lines 44-47), page heading + primary CTA row.
- **Distinct loading/error/empty/populated states** (`isLoading`, `isError` from the query, line 38) — UI-SPEC mandates all four visually distinct on every screen.
- `formatMoney(value, currency, locale)` for every amount; `CURRENCY_OPTIONS` for currency selects (imports at `AccountsPage.tsx` lines 21-24).
- **Delete → Undo Snackbar** reversible-by-default (UI-SPEC §3d/§4c) mirrors the archive/restore Snackbar pattern.

> `Tabs`/`Tab` (issued/received split) and `Accordion` (recurring item → occurrences) are **Novel Piece 6** — first use in the repo; follow UI-SPEC §3 (lines 169-175) and §4 (lines 216-242). Both are stock `@mui/material` v9 components (no new dependency).

---

### `i18n/locales/{en,fa}/{cheques,recurring,dashboard}.json` (config)

**Analog:** `i18n/locales/en/transactions.json` (flat key→string JSON namespace) — exact shape. Register the three new namespaces the same way the existing ones are registered. **All copy is already written** in UI-SPEC's Copywriting Contract (lines 324-455, both locales) — copy it verbatim, including the `[backend]` rows which go into `messages.py` (see below), and the ZWNJ typography in the fa strings.

---

### `app/Router.tsx` + `app/AppBar.tsx` (route/component, modified)

**Analog:** themselves — exact.

`Router.tsx` (lines 33-40): add `<Route path="/" element={<ProtectedRoute><UpcomingDuePage/></ProtectedRoute>} />` (the new authenticated index, UI-SPEC §1 lines 133-134), `/cheques`, `/recurring` — each `ProtectedRoute`-gated exactly like `/transactions`.

`AppBar.tsx` (lines 42-60): add `MenuItem`s in the UI-SPEC order (Dashboard → Transactions → Cheques → Recurring → Accounts → …, UI-SPEC line 130), each `onClick={() => { setAnchorEl(null); navigate("/..."); }}`, label via `t("...MenuItem")`. Nav strings go in `common.json`.

---

## Shared Patterns

### Owner scoping (Access Control — ASVS V4)
**Source:** `apps/core/models.py` (`OwnedModel`/`for_user`, lines 24-56), `apps/core/viewsets.py` (`OwnedModelViewSet`, lines 22-34), `apps/core/serializer_fields.py` (`OwnedPrimaryKeyRelatedField`, lines 25-34), `apps/core/admin.py` (`OwnedModelAdmin`, lines 21-58).
**Apply to:** all three new models, all new viewsets, every FK in every new serializer, all new admin registrations, both Celery tasks.
```python
# viewset: subclasses set ONLY queryset + serializer_class; scoping is automatic
class OwnedModelViewSet(viewsets.ModelViewSet):
    permission_classes = [permissions.IsAuthenticated, IsOwner]
    def get_queryset(self): return super().get_queryset().for_user(self.request.user)
    def perform_create(self, serializer): serializer.save(owner=self.request.user)
```

### Money & dates discipline
**Source:** `apps/accounting/models.py` line 33/113 (`DecimalField(max_digits=20, decimal_places=3)`), line 114 (`DateField`, never `DateTimeField`); frontend `AddTransactionDialog.tsx` line 265 (`dateObjectToApi` → Gregorian ISO on the wire).
**Apply to:** every amount field/serializer/hook (never float, `str` on the wire and in `NotificationEvent.context`), every due date (`DateField` Gregorian, Jalali only at the picker boundary — D-10). Backend serializers use plain `serializers.DateField()` (not `JalaliDateField`) — RESEARCH lines 620-621.

### Notification producer contract (locked boundary)
**Source:** `apps/notifications/models.py` `NotificationEvent` + conditional unique constraint (lines 52-79), `apps/notifications/messages.py` `render_message` (lines 90-109).
**Apply to:** the FSM `bounce()` side-effect and `dispatch_due_reminders`. Create a `NotificationEvent` via `get_or_create(owner=..., dedupe_key=..., defaults={"event_type":..., "context": {money-as-str}})` and nothing else. **`render_message` raises `ValueError` on an unknown `event_type`** (lines 99-103) → every new event type MUST be added to `MESSAGES`+`LINKS` in the same wave (Pitfall 1, RESEARCH lines 639-643).

### Message registry additions (REQUIRED cross-app edit — the crash gate)
**Source:** `apps/notifications/messages.py` `"test"` entry (lines 36-59) — the exact dict shape to extend.
**Apply to:** add these 7 `event_type`s to `MESSAGES` (en+fa `{"title","body"}`) and `LINKS` — **copy is already written** in UI-SPEC §6 (lines 283-299) and the `[backend]` Copywriting rows (lines 440-453):

| event_type | LINKS target |
|---|---|
| `cheque_due_soon`, `cheque_due_today`, `cheque_overdue`, `cheque_bounced` | `/cheques` |
| `occurrence_due_soon`, `occurrence_due_today`, `occurrence_overdue` | `/recurring` |

Test `render_message` for each new type (RESEARCH Test Map line 744).

### Celery beat + INSTALLED_APPS + routing (cross-app edits)
**Source:** `backend/config/settings/base.py` lines 42-43 (`INSTALLED_APPS`), 227-233 (`CELERY_TASK_ROUTES`), 249-254 (`CELERY_BEAT_SCHEDULE`); `backend/api/urls.py` lines 31-36 (router registration), 44-67 (literal-path-before-router.urls caveat).
**Apply to:** add `apps.cheques`, `apps.recurring` to `INSTALLED_APPS` (django-fsm-2 does NOT go in INSTALLED_APPS — RESEARCH line 38); add `materialize-recurring-occurrences` + `dispatch-due-reminders` beat entries with **stable names** (Pitfall 8, base.py line 247-248); set `CELERY_TIMEZONE = "Asia/Tehran"` so "due today"/"overdue" match the user's day (RESEARCH lines 592, Pitfall 4). New tasks under `apps.recurring.tasks`/`apps.cheques.tasks` match no route → land on the default `celery` queue, which IS consumed (RESEARCH line 589). Register `upcoming/` as a literal `path(...)` BEFORE `router.urls` (urls.py lines 38-43 caveat).

---

## No Analog Found (route to RESEARCH / UI-SPEC, do NOT force a repo analog)

| # | Piece | Where it lives | Follow instead |
|---|-------|----------------|----------------|
| 1 | **django-fsm-2 FSM** — `FSMField(protected=True)` + `@transition` methods + per-transition DRF `@action` catching `TransitionNotAllowed` → **409**. First FSM in the project; nothing in the repo uses a state machine or a protected field. | `apps/cheques/models.py`, `apps/cheques/viewsets.py` | **RESEARCH Pattern 1** (lines 302-343), **Pattern 2** (lines 344-381), **Code Examples** (lines 672-699). Add `django-fsm-2==4.2.4` to `requirements/base.txt`; import name stays `django_fsm`. |
| 2 | **Cross-app atomic Transaction service** — `cash_cheque`/`pay_occurrence` create a `Transaction` in `apps.accounting` directly (there is NO `create_transaction` service to call), sign by direction, link + advance FSM/occurrence, all atomic. `create_transfer` gives the *style* only; the cross-app write and sign logic are novel. | `apps/cheques/services.py`, `apps/recurring/services.py` | **RESEARCH Pattern 3** (lines 383-418) + Pitfall 3 (lines 650-653). Mirror sign rule from `apps/accounting/serializers.py` line 171. |
| 3 | **Jalali-month cadence stepping** (D-11) — `next_jalali_month(greg)` advances one Jalali month via `jdatetime`, clamps Esfand/short-month days, returns Gregorian. No date-arithmetic analog exists. | `apps/recurring/tasks.py` (helper) | **RESEARCH Cadence §** (lines 436-456). Live-verify `j_days_in_month` in the container (STATE.md jdatetime precedent). |
| 4 | **Escalating reminder scan + dedupe** — single daily `dispatch_due_reminders` across both apps, `_stage_for` (lead/due/overdue) windows, `dedupe_key = {domain}:{id}:{period}:{stage}`, reads `NotificationPreference.lead_time_days` (first consumer). The `get_or_create` idiom has an analog (notifications/tasks.py); the escalation/window/key logic does not. | `apps/recurring/tasks.py` | **RESEARCH Reminders §** (lines 495-559). |
| 5 | **Combined Upcoming/Due dashboard** — read-only aggregation across cheques + recurring occurrences + per-currency pending-cheque "Expected" figures (D-03). `TransactionViewSet.summary` gives single-app aggregation shape only; the cross-app read + the whole screen are novel. | `apps/recurring/viewsets.py` `UpcomingView` (or a dedicated endpoint), `features/dashboard/UpcomingDuePage.tsx`, `lib/api/useUpcoming.ts` | **UI-SPEC §2** (lines 136-168), grouping/sort resolution (lines 305-307). Never blend currencies; expected figures never colored/balance-styled (D-03). |
| 6 | **MUI `Tabs` + `Accordion`** — first use of either in the frontend. Tabs split cheques issued/received; Accordion nests each recurring item's occurrences. | `features/cheques/ChequesPage.tsx`, `features/recurring/RecurringPage.tsx` | **UI-SPEC §3** (lines 169-175) + **§4** (lines 216-242). Stock `@mui/material` v9 — no new dependency. |

---

## Metadata

**Analog search scope:** `backend/apps/{core,accounting,notifications,users}`, `backend/config/settings/base.py`, `backend/api/urls.py`, `frontend/src/{app,features/{transactions,accounts},lib/api,i18n/locales}`.
**Files read for excerpts:** `accounting/{models,services,viewsets,serializers,admin,filters}.py`, `core/{models,viewsets,serializer_fields,admin}.py`, `notifications/{tasks,messages,models}.py`, `accounting/tests/test_transaction_isolation.py`, `settings/base.py`, `api/urls.py`, `frontend/lib/api/{useTransactions,useAccounts}.ts`, `frontend/features/transactions/AddTransactionDialog.tsx`, `frontend/features/accounts/AccountsPage.tsx`, `frontend/app/{Router,AppBar}.tsx`.
**Pattern extraction date:** 2026-07-17
</content>
</invoke>
