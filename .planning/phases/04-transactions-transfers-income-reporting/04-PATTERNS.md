# Phase 4: Transactions, Transfers, Income & Reporting - Pattern Map

**Mapped:** 2026-07-13
**Files analyzed:** 27 new/modified files (10 backend source, 7 backend test, 10 frontend)
**Analogs found:** 20 / 27 (7 pieces are genuinely novel — flagged "No analog — follow RESEARCH.md Pattern N")

Phase 1–3 conventions are strong and nearly every file has a direct in-repo template. The exceptions are exactly the four novel pieces called out below (transfer service, summary aggregation endpoint, `useInfiniteQuery` list hook, first real `react-multi-date-picker` consumer) — for those, 04-RESEARCH.md's Patterns 3, 5, 6, 7 are the authoritative "code to copy," not any existing repo file.

## File Classification

### Backend

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `backend/apps/accounting/models.py` (MOD: + `IncomeSource`, `Transaction`) | model | CRUD | same file — `Account`/`Category` (lines 12–51) | exact (IncomeSource); exact-plus-additions (Transaction: constraints/indexes/signed amount from RESEARCH Pattern 1) |
| `backend/apps/accounting/migrations/0002_*.py` | migration | — | generated via `makemigrations` | n/a |
| `backend/apps/core/serializer_fields.py` (MOD: + `OwnedPrimaryKeyRelatedField`) | utility (serializer field) | request-response | `OwnedQuerySet.for_user()` convention (`apps/core/models.py:14-17`) | role-match — **field itself is novel; follow RESEARCH.md Pattern 2** |
| `backend/apps/accounting/serializers.py` (MOD: + `IncomeSourceSerializer`, `TransactionSerializer`, `TransferSerializer`; + `AccountSerializer.current_balance`) | serializer | request-response | same file — `AccountSerializer`/`CategorySerializer` | exact (IncomeSource); role-match (Transaction cross-field `validate()` per RESEARCH Pattern 2; TransferSerializer is a plain non-model Serializer — Pattern 3) |
| `backend/apps/accounting/services.py` (NEW: transfer pair ops) | service | CRUD (atomic multi-row) | **none** | **No analog — follow RESEARCH.md Pattern 3** |
| `backend/apps/accounting/filters.py` (NEW: `TransactionFilterSet`) | config (FilterSet) | request-response | `CategoryViewSet.filterset_fields` (`viewsets.py:17-18`) proves the backend is wired | partial — **class-form FilterSet is new; follow RESEARCH.md Pattern 4** |
| `backend/apps/accounting/viewsets.py` (MOD: + `IncomeSourceViewSet`, `TransactionViewSet` + `summary` action, transfer views, `AccountViewSet` balance annotation, `ProtectedError`→409 destroy handling) | controller | request-response + aggregation | same file — `AccountViewSet`/`CategoryViewSet` | exact (zero-override viewsets); **summary action & balance annotation have no analog — follow RESEARCH.md Pattern 5**; transfer endpoint — Pattern 3 |
| `backend/apps/accounting/admin.py` (MOD: register both models) | config (admin) | — | same file + `apps/core/admin.py:21-58` (`OwnedModelAdmin.owner_scoped_fk_fields`) | exact — Transaction is the **first real consumer** of `owner_scoped_fk_fields` |
| `backend/api/urls.py` (MOD: register 3 new routes) | route | — | itself (lines 11–22) | exact |
| `backend/apps/accounting/tests/test_income_sources_api.py`, `test_transactions_api.py`, `test_transfers.py`, `test_reports.py`, `test_filters.py` (NEW); `test_accounts_api.py` (MOD: balance) | test | request-response | `tests/test_accounts_api.py` (fixture-based style) | exact structure |
| `backend/apps/accounting/tests/test_transaction_isolation.py`, income-source isolation (NEW) | test | request-response | `tests/test_account_isolation.py` (class + `setup_method` style) | exact structure — extend with the FK-write-path case (RESEARCH Pitfall 2) |

### Frontend

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `frontend/src/lib/api/useIncomeSources.ts` (NEW) | hook | CRUD (bounded list) | `lib/api/useCategories.ts` | exact — direct clone incl. the exhaust-all-pages loop (correct for bounded picker data) |
| `frontend/src/lib/api/useTransactions.ts` (NEW) | hook | CRUD + infinite pagination | `lib/api/useAccounts.ts` (mutations only) | role-match for mutations; **list query has no analog — follow RESEARCH.md Pattern 7 (`useInfiniteQuery`). Do NOT copy the `while (url)` loop (useAccounts.ts:34-43) for the list — RESEARCH Pitfall 7** |
| `frontend/src/lib/date/apiDate.ts` (NEW) | utility | transform | `lib/date/dateAdapter.ts` (import style, subpath imports) | partial — **conversion helpers are novel; follow RESEARCH.md Pattern 6** |
| `frontend/src/features/transactions/TransactionsPage.tsx` (NEW) | component (screen) | request-response | `features/accounts/AccountsPage.tsx` | role-match — states/snackbar/heading+CTA copied; list+summary+filter composition is new per UI-SPEC §2 |
| `frontend/src/features/transactions/AddTransactionDialog.tsx` (NEW) | component (dialog form) | request-response | `AccountsPage.tsx` dialog (lines 199–270) | role-match — RHF `Controller`, dirty-gating, `amountPatternFor`, `toEnglishDigits` all copied; **type toggle + date picker field are novel — RESEARCH.md Pattern 6 + UI-SPEC §2e** |
| `frontend/src/features/transactions/FilterBar.tsx` (NEW) | component | request-response (query-param building) | `AccountsPage.tsx` Select/TextField controls | partial — **date-picker filters + `dateObjectToApi()` conversion have no analog — RESEARCH.md Pattern 6 / Pitfall 6** |
| `frontend/src/features/transactions/SummarySection.tsx` (NEW) | component (report display) | request-response (read-only aggregate) | **none** (`formatMoney` usage from AccountsPage.tsx:162 is the only reused fragment) | **No analog — follow RESEARCH.md Pattern 7 recommendation + UI-SPEC §2b (per-currency groups, proportion bars, no chart lib)** |
| `frontend/src/features/income-sources/IncomeSourcesPage.tsx` (NEW) | component (screen) | CRUD | `features/accounts/AccountsPage.tsx` | near-exact — same archive UX minus currency/balance fields (UI-SPEC §3) |
| `frontend/src/app/Router.tsx` (MOD: 2 routes), `frontend/src/app/AppBar.tsx` (MOD: 2 menu items) | route/nav | — | themselves | exact |
| `frontend/src/i18n/index.ts` (MOD) + `locales/{en,fa}/transactions.json` (NEW) + `common.json`/`categories.json` additions | config (i18n) | — | `i18n/index.ts` + `locales/en/accounts.json` | exact |
| `frontend/src/features/categories/CategoriesPage.tsx` (MOD: 409 copy) + `lib/api/useCategories.ts` (MOD: surface status on delete error) | component/hook | request-response | themselves | exact — see Pattern Assignment "Category 409" below |
| Frontend tests (`useTransactions.test.ts`, `useIncomeSources.test.ts`, `apiDate.test.ts`, `AddTransactionDialog.test.tsx`, `TransactionsPage.test.tsx`, `FilterBar.test.tsx`) | test | — | `lib/api/useAccounts.test.ts` (hooks), `features/accounts/AccountsPage.test.tsx` (screens), `lib/date/dateAdapter.test.ts` (date utils) | exact structure |

## Pattern Assignments

### `backend/apps/accounting/models.py` — `IncomeSource` + `Transaction` (model, CRUD)

**Analog:** same file, `Account` and `Category` (`backend/apps/accounting/models.py:12-51`)

**Model shape to copy** (Account, lines 12–34 — archive flag, ordering, docstring style, Decimal convention):

```python
class Account(OwnedModel):
    """...docstring explains decisions with D-refs..."""
    name = models.CharField(max_length=100)
    currency = models.CharField(max_length=10, choices=CURRENCY_CHOICES)
    # max_digits=20/decimal_places=3 is the storage precision ceiling across all
    # 4 currencies ... never FloatField (PITFALLS.md Pitfall 1).
    opening_balance = models.DecimalField(max_digits=20, decimal_places=3)
    is_archived = models.BooleanField(default=False)

    class Meta:
        ordering = ["name"]  # closes Phase 1's deferred UnorderedObjectListWarning item

    def __str__(self):
        return self.name
```

- `IncomeSource` = exact clone of this shape: `OwnedModel` base, `name` CharField(100), `is_archived` default False, `Meta.ordering = ["name"]`, `__str__`. (D-03/D-05.)
- Choice-list convention: module-level `CATEGORY_TYPE_CHOICES` (lines 6–9) — define `TRANSACTION_KIND_CHOICES` the same way in the same file.
- `Transaction`: base + owner FK come from `OwnedModel` (`apps/core/models.py:44-53`); everything Transaction-specific (kind, PROTECT FKs, signed `DecimalField(max_digits=20, decimal_places=3)` amount, `DateField` date, `transfer_group` UUID, `Meta.ordering = ["-date", "-id"]`, `owner+date`/`owner+kind` indexes, `CheckConstraint(condition=...)` — note `condition=`, not `check=`, on Django 5.2) is spelled out verbatim in **RESEARCH.md Pattern 1** — copy that code, not an existing model.

### `backend/apps/accounting/serializers.py` — three new serializers + balance field (serializer, request-response)

**Analog:** same file (`backend/apps/accounting/serializers.py:1-34`)

**Base ModelSerializer shape + immutability defense-in-depth** (lines 6–18):

```python
class AccountSerializer(serializers.ModelSerializer):
    class Meta:
        model = Account
        fields = ["id", "name", "currency", "opening_balance", "is_archived", "owner", "created_at", "updated_at"]
        read_only_fields = ["owner", "created_at", "updated_at"]

    def update(self, instance, validated_data):
        # D-01: opening_balance is immutable after creation. Silently dropped ...
        validated_data.pop("opening_balance", None)
        return super().update(instance, validated_data)
```

- `IncomeSourceSerializer`: clone `AccountSerializer` shape — fields `["id", "name", "is_archived", "owner", "created_at", "updated_at"]`, same `read_only_fields`.
- `TransactionSerializer`: same Meta shape, but every FK (`account`, `category`, `income_source`) MUST be an explicit `OwnedPrimaryKeyRelatedField` — **no analog exists; copy RESEARCH.md Pattern 2 verbatim** (the field belongs in `apps/core/serializer_fields.py`, reusing `.for_user()` from `apps/core/models.py:14-17`). Cross-field `validate()` rules (kind↔category_type match, income requires income_source, positive input amount, sign applied from kind, archived-entity rejection on create, transfer-kind rejected) are in Pattern 2's notes. `transfer_group`/`transfer_peer_account_name` read-only.
- `TransferSerializer`: plain (non-model) `serializers.Serializer` — **no analog; RESEARCH.md Pattern 3's endpoint-shape notes** (both accounts via `OwnedPrimaryKeyRelatedField`, `from != to`, same currency, `amount > 0`).
- `AccountSerializer.current_balance`: **no analog; copy RESEARCH.md Pattern 5's `SerializerMethodField` with the non-annotated-instance `getattr` fallback** — omitting the fallback silently reports `opening_balance` as the balance on create/update responses.

### `backend/apps/accounting/services.py` — transfer pair operations (service, atomic multi-row CRUD)

**No analog — follow RESEARCH.md Pattern 3.** There is no `services.py` anywhere in the repo and no existing multi-row atomic write. The only related repo convention is:
- All owned reads inside the service go through `Transaction.objects.for_user(owner)` (`apps/core/models.py:14-17`) — never `.filter(owner=...)` directly.
- `create_transfer` / `update_transfer` (with `select_for_update()`) / `delete_transfer`, each `@transaction.atomic`, pair addressed by `transfer_group` — copy Pattern 3's code.

### `backend/apps/accounting/filters.py` — `TransactionFilterSet` (config, request-response)

**Partial analog:** `CategoryViewSet` (`backend/apps/accounting/viewsets.py:14-18`) proves `DjangoFilterBackend` is installed and wired:

```python
class CategoryViewSet(OwnedModelViewSet):
    queryset = Category.objects.all()
    serializer_class = CategorySerializer
    filter_backends = [DjangoFilterBackend]
    filterset_class = ...  # currently: filterset_fields = ["category_type"]
```

The class-form FilterSet (date `gte`/`lte`, FK NumberFilters, abs-magnitude `amount_min`/`amount_max` Q-expressions) is new to the repo — **copy RESEARCH.md Pattern 4 verbatim** into the new `filters.py`. `TransactionViewSet` swaps `filterset_fields` shorthand for `filterset_class = TransactionFilterSet`.

### `backend/apps/accounting/viewsets.py` — new viewsets + summary + 409 handling (controller)

**Analog:** same file + `apps/core/viewsets.py:8-19`:

```python
class OwnedModelViewSet(viewsets.ModelViewSet):
    permission_classes = [permissions.IsAuthenticated, IsOwner]

    def get_queryset(self):
        return super().get_queryset().for_user(self.request.user)

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user)
```

- `IncomeSourceViewSet`: zero-override clone of `AccountViewSet` (`viewsets.py:9-11`) — set only `queryset`/`serializer_class`. Never override `get_queryset`/`perform_create`.
- `TransactionViewSet`: same base + `filterset_class` + the **transfer-leg mutation guard** (reject PATCH/DELETE on `kind="transfer"` with 400 + `use_transfer_endpoint` code — RESEARCH Pitfall 3).
- `summary` `@action`: **no analog (first aggregate endpoint in the repo) — copy RESEARCH.md Pattern 5**, including the mandatory explicit `.order_by(...)` after `.values()` (Pitfall 4: `Meta.ordering` poisons GROUP BY) and positive-magnitude response shaping.
- `AccountViewSet.get_queryset()` balance annotation: **no analog — RESEARCH.md Pattern 5** (`Coalesce(Sum(...), Value(Decimal("0")), output_field=DecimalField(max_digits=20, decimal_places=3))`).
- Transfer endpoints: **not** an `OwnedModelViewSet` (no backing model) — small ViewSet/APIView calling `services.py`, every queryset via `.for_user()`, 404-not-403 for unowned groups (RESEARCH Pattern 3).
- `ProtectedError`→409 destroy handling for `CategoryViewSet` + `AccountViewSet` + `IncomeSourceViewSet` (Pitfall 1): no analog — a small shared mixin (RESEARCH recommends placing it in `apps/core`) catching `django.db.models.deletion.ProtectedError` and returning 409 `{"detail": "in_use"}`.

### `backend/apps/accounting/admin.py` (config)

**Analog:** same file (`backend/apps/accounting/admin.py:6-17`) + `apps/core/admin.py:21-58`.

```python
class AccountAdmin(OwnedModelAdmin):
    list_display = ("name", "currency", "opening_balance", "is_archived")
    list_filter = ("currency", "is_archived")

admin_site.register(Account, AccountAdmin)
```

New: `IncomeSourceAdmin` (name/is_archived) and `TransactionAdmin`. **Transaction is the first owned model with owned FKs — it MUST declare `owner_scoped_fk_fields = ("account", "category", "income_source")`** per `OwnedModelAdmin`'s docstring mandate (`apps/core/admin.py:29-32`); no prior registration exercises this, but the base class already implements the scoping + save-guard (lines 38–58).

### `backend/api/urls.py` (route)

**Analog:** itself (lines 11–22). Copy the register pattern:

```python
router.register("accounts", AccountViewSet, basename="account")
router.register("categories", CategoryViewSet, basename="category")
```

Add `router.register("transactions", ...)`, `router.register("income-sources", ...)`, and the transfers routes (router-registered ViewSet or explicit `path(...)` entries in the `urlpatterns` list, matching `users/me/settings/`'s `path()` precedent for non-model views).

### Backend tests (test, request-response)

**Two coexisting house styles — keep both, matched to purpose:**

**Isolation tests** — analog `tests/test_account_isolation.py` (class + `setup_method`, module-level `LIST_URL`/`detail_url`, 404-not-403 assertions, ORM `for_user` exclusion test):

```python
@pytest.mark.django_db
class TestAccountIsolation:
    def setup_method(self):
        self.alice = User.objects.create_user(email="alice-acct-iso@example.com", ...)
        self.bob = User.objects.create_user(...)
        ...

    def test_cannot_retrieve_other_users_object_by_guessed_id(self):
        client = APIClient()
        client.force_authenticate(self.alice)
        resp = client.get(detail_url(self.bob_account.id))
        assert resp.status_code == 404  # 404, not 403 -- don't confirm the row exists at all
```

Extend for Transaction/IncomeSource **plus** the FK-write-path cases (cross-owner `account`/`category`/`income_source` ID on POST/PATCH → 400; RESEARCH's Code Examples section has the exact test shape). Note: per-test-file unique emails (`alice-acct-iso@example.com`) avoid collisions.

**API/behavior tests** — analog `tests/test_accounts_api.py` (conftest `api_client`/`alice` fixtures, `force_authenticate`, string-decimal assertions like `resp.data["opening_balance"] == "100.500"`):

```python
def test_create_account_valid_payload(self, api_client, alice):
    api_client.force_authenticate(alice)
    resp = api_client.post(LIST_URL, {"name": "Checking", "currency": "USD", "opening_balance": "100.50"}, format="json")
    assert resp.status_code == 201
```

Fixtures `alice`/`bob`/`api_client` live in `backend/conftest.py:37-53`. New Phase 4 test money assertions follow the string-decimal convention (`"100.500"`, 3 places).

### `frontend/src/lib/api/useIncomeSources.ts` (hook, bounded CRUD)

**Analog:** `frontend/src/lib/api/useCategories.ts` — **direct clone, whole file.** Type + payload types (lines 6–22), path constant + query-key helper (24–33), the exhaust-all-pages `while (url)` list query (35–53 — correct here: bounded picker data), and create/update mutations invalidating the list key (55–87). Swap in `is_archived` (no `category_type`), and clone `useArchiveAccount`/`useUnarchiveAccount` wrappers from `useAccounts.ts:82-96` instead of `useDeleteCategory` (D-05: archive, not delete).

### `frontend/src/lib/api/useTransactions.ts` (hook, infinite pagination + mutations)

**Mutations analog:** `useAccounts.ts:48-80` — copy the `useMutation` + `apiFetch` + `if (!res.ok) throw` + `onSuccess` invalidation shape:

```typescript
export function useCreateAccount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: AccountCreatePayload): Promise<Account> => {
      const res = await apiFetch(ACCOUNTS_PATH, { method: "POST", body: JSON.stringify(payload) });
      if (!res.ok) throw new Error("Failed to create account");
      return res.json();
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ACCOUNTS_QUERY_KEY }); },
  });
}
```

Phase 4 difference: every transaction/transfer mutation invalidates **both** `["transactions"]` (prefix covers list + summary) **and** `["accounts"]` (balances changed — RESEARCH Pitfall 8).

**List query: No analog — follow RESEARCH.md Pattern 7 (`useInfiniteQuery`, v5 shape with `initialPageParam` + `getNextPageParam: (lastPage) => lastPage.next`).** Explicitly do NOT copy `useAccounts.ts:31-44`'s `while (url)` exhaust-all-pages loop (RESEARCH Pitfall 7 — unbounded ledger). The summary query (`useQuery` keyed `["transactions", "summary", filters]`) shares the same filter object (D-09).

Amounts stay `string` end-to-end — copy the type comment convention from `useAccounts.ts:8`: `// Decimal serialized as a string -- never parse to Number`.

### `frontend/src/lib/date/apiDate.ts` (utility, transform)

**No analog — follow RESEARCH.md Pattern 6.** Only reused fragments: the subpath-import style and calendar/locale objects from `frontend/src/lib/date/dateAdapter.ts:3-6`:

```typescript
import persian from "react-date-object/calendars/persian";
import persian_fa from "react-date-object/locales/persian_fa";
import gregorian from "react-date-object/calendars/gregorian";
import gregorian_en from "react-date-object/locales/gregorian_en";
```

Implement `dateObjectToApi()` / `apiToDateObject()` exactly as Pattern 6 shows (Gregorian-only wire format; `gregorian_en` guarantees ASCII digits). Note Assumption A2: verify `DateObject.toFirstOfMonth()` at implementation; fallback `.setDay(1)`. `useCalendarConfig(calendarPref)` (`dateAdapter.ts:14-22`) supplies the display calendar/locale — first real consumer this phase.

### `frontend/src/features/transactions/TransactionsPage.tsx` (screen)

**Analog:** `frontend/src/features/accounts/AccountsPage.tsx` — copy these blocks:

**Distinct loading/error/empty states** (lines 302–340 — house style, all four states visually distinct per UI-SPEC §2c; Phase 4 adds a second, differently-worded filtered-empty state):

```tsx
if (isLoading) {
  return (
    <Container maxWidth="sm" sx={{ py: 3 }}>
      <Box sx={{ display: "flex", justifyContent: "center", mt: 6 }}>
        <CircularProgress aria-label={t("accounts:loadingLabel")} />
      </Box>
    </Container>
  );
}
if (isError) {
  return (
    <Container maxWidth="sm" sx={{ py: 3 }}>
      <Box sx={{ mt: 6 }}><Alert severity="error">{t("common:genericError")}</Alert></Box>
    </Container>
  );
}
```

**Heading + CTA row** (lines 344–349) and **row rendering as `ListItem` + `Paper` with 44×44 `IconButton` actions** (lines 143–197). **Money display** (line 162): `formatMoney(account.opening_balance, account.currency, locale)` with `useLocale()` from `features/locale/LocaleProvider` (line 24/45) — every amount in list rows and summary totals goes through this exact call.

**Snackbar + Undo pattern** (lines 285–300 — Phase 4's delete-Undo per UI-SPEC §2d reuses this `action=` slot; all mutating handlers wrapped in try/catch as in lines 108–135):

```tsx
<Snackbar open={snackbar.open} autoHideDuration={4000} onClose={closeSnackbar}>
  <Alert
    severity={snackbar.kind === "saveError" ? "error" : "success"}
    action={
      snackbar.kind === "archived" ? (
        <Button color="inherit" size="small" onClick={handleUndo}>
          {t("accounts:undoAction")}
        </Button>
      ) : undefined
    }
  >
    {snackbarMessage()}
  </Alert>
</Snackbar>
```

Novel composition (FilterBar + SummarySection + infinite list + "Load more") follows UI-SPEC §2; `Container maxWidth="md"` (per UI-SPEC, wider than AccountsPage's `sm`).

### `frontend/src/features/transactions/AddTransactionDialog.tsx` (dialog form)

**Analog:** AccountsPage.tsx dialog (lines 199–270) + form setup (lines 57–106):

**RHF setup, dirty-gating, submit try/catch** (lines 57–106): `useForm` + `Controller`, `disabled={isEditMode ? !isDirty : !canSubmitCreate}` on the primary button (line 265), submit wrapped in try/catch setting saved/saveError snackbar.

**Amount input pattern** (lines 35–41 + 235–261) — copy `amountPatternFor` and the normalized, LTR-forced TextField:

```tsx
const amountPatternFor = (currency: Account["currency"]): RegExp => {
  const places = CURRENCY_DECIMAL_PLACES[currency];
  return places > 0 ? new RegExp(`^-?\\d+(\\.\\d{1,${places}})?$`) : /^-?\d+$/;
};
// ...
<TextField
  {...field}
  onChange={(e) => field.onChange(toEnglishDigits(e.target.value))}
  ...
  slotProps={{ htmlInput: { dir: "ltr", inputMode: "decimal" } }}
/>
```

Phase 4 note: the transaction amount input is **unsigned** (wire is positive + `kind` per RESEARCH Pitfall 5) — planner should use an unsigned variant of the pattern (drop the `-?`) or validate `> 0` separately. `amountPatternFor` currently lives inline in AccountsPage.tsx — a third consumer (dialog + filter bar) justifies hoisting it next to `CURRENCY_DECIMAL_PLACES` in `lib/money/formatMoney.ts` (planner's call; UI-SPEC references it as "the existing `amountPatternFor()` pattern").

**Select-with-options pattern** (lines 222–234, `Controller` + MUI `Select` over `CURRENCY_OPTIONS`) — template for the Account/Category/Income-source/From/To pickers (options filtered: active-only, type-scoped, same-currency for To — UI-SPEC §2e).

**Novel, no analog:** the `ToggleButtonGroup` type selector (UI-SPEC §2e) and the `react-multi-date-picker` date field via RHF `<Controller>` (**RESEARCH.md Pattern 6** — first picker consumer in the codebase).

### `frontend/src/features/transactions/FilterBar.tsx` (component)

**Partial analog:** Select/TextField control patterns from AccountsPage's dialog (above); account options from `useAccountsQuery()`, categories from `useCategoriesQuery()`. Min/max amount fields reuse the amount-input pattern (LTR, `toEnglishDigits`, `amountPatternFor`). **Date-range pickers + query-param conversion have no analog — RESEARCH.md Pattern 6 / Pitfall 6: every picked date passes through `dateObjectToApi()` before entering the query string** (a raw Jalali string silently parses as ancient-Gregorian). Default range = "this month" in the user's `calendar_pref` (UI-SPEC).

### `frontend/src/features/transactions/SummarySection.tsx` (report display)

**No analog — follow RESEARCH.md Pattern 5's response shape + UI-SPEC §2b.** Reused fragments only: `Paper` panel + `h6` heading structure from CategoriesPage's `renderColumn` (`CategoriesPage.tsx:173-199`), currency `Chip` with `<bdi>` from AccountsPage.tsx:157 (`<Chip label={<bdi>{account.currency}</bdi>} variant="outlined" size="small" />`), totals via `formatMoney`. Proportion bars: neutral `grey.400` on `grey.200`, percentage-width in normal flow (RTL-safe) — no chart library. Per-currency groups, never blended (D-06/D-07). Per-panel loading (`CircularProgress`) / error (`Alert`) / empty states distinct from the list's.

### `frontend/src/features/income-sources/IncomeSourcesPage.tsx` (screen)

**Analog:** `AccountsPage.tsx` — **near-exact clone minus currency/balance.** Copy wholesale: page scaffold + heading/CTA (lines 342–367), `renderRow` with Edit + Archive/Unarchive `IconButton`s and archived 0.6-opacity + chip treatment (lines 143–197), `showArchived` Switch + Divider (lines 353–363), single-Name-field dialog (CategoriesPage.tsx:201-225 is the closer dialog analog — name-only), snackbar with archive-Undo (lines 285–300), all four states (lines 302–340). No delete action in the UI (D-05).

### Category 409 handling (MOD: `CategoriesPage.tsx` + `useCategories.ts`)

**Analog:** themselves. Two required changes (RESEARCH Pitfall 1 / UI-SPEC §4):
1. `useCategories.ts:89-102` — `useDeleteCategory` currently throws `new Error("Failed to delete category")`, discarding the status code. It must surface the 409 distinctly (e.g. throw an error carrying `res.status`) so the page can branch.
2. `CategoriesPage.tsx:112-123` — `handleConfirmDelete`'s catch currently always shows `deleteError`; add a 409 branch showing the new `categories:deleteInUseError` copy ("This category is used by existing transactions and can't be deleted." — exact strings in UI-SPEC Copywriting Contract).

### Routing, nav, i18n (MOD)

- `Router.tsx:19-30` — copy the `ProtectedRoute`-wrapped route shape for `/transactions` and `/income-sources`.
- `AppBar.tsx:38-46` — copy the `MenuItem` + `navigate` shape; final order per UI-SPEC §1: Transactions → Accounts → Categories → Income sources → Settings → divider → Sign out. New keys in `common` namespace (`transactionsMenuItem`, `incomeSourcesMenuItem`).
- `i18n/index.ts` — copy the accounts.json registration exactly: import `en/transactions.json` + `fa/transactions.json`, add to both `resources` maps and the `ns` array. All strings come from UI-SPEC's Copywriting Contract (complete en/fa table).

### Frontend tests

**Hook tests — analog `lib/api/useAccounts.test.ts`:** `createWrapper()` with a retry-disabled `QueryClient` (lines 14–20), `useAuthStore.setState({ accessToken: "fake-token", status: "authenticated" })` in `beforeEach`, `vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(JSON.stringify({ count, next, previous, results }), { status: 200 }))`, `renderHook` + `waitFor`. The existing multi-page test (following `next`) is the direct template for asserting `useInfiniteQuery` cursor-following.
**Screen tests — analog `features/accounts/AccountsPage.test.tsx`.** **Date tests — analog `lib/date/dateAdapter.test.ts`** (contains the live-verified Jalali 1404-01-01 ↔ 2025-03-21 pair for Pitfall 6's query-string assertion).

## Shared Patterns

### Multi-tenancy chain (apply to every new backend file)
**Source:** `backend/apps/core/models.py:5-56`, `viewsets.py:8-19`, `permissions.py:4-9`, `admin.py:21-58`
Model inherits `OwnedModel` → viewset inherits `OwnedModelViewSet` (zero overrides of `get_queryset`/`perform_create`) → admin inherits `OwnedModelAdmin` → all ad-hoc reads via `.for_user(user)` (never raises; returns `.none()` for anonymous). Serializer FK write paths are the one gap the chain does NOT cover — `OwnedPrimaryKeyRelatedField` (RESEARCH Pattern 2) closes it.

### Money handling
**Source:** `backend/apps/accounting/models.py:22-27` (Decimal 20,3 + comment), `frontend/src/lib/money/formatMoney.ts:97-132`, `currencyOptions.ts`, `frontend/src/lib/date/persianDigits.ts` (`toEnglishDigits`)
`DecimalField(max_digits=20, decimal_places=3)` storage; string on the wire; `formatMoney(value, currency, locale)` for all display (handles sign, rounding via BigInt round-half-up, Persian digits, per-currency places); `toEnglishDigits` on every amount `onChange`; `CURRENCY_OPTIONS`/`CURRENCY_DECIMAL_PLACES` as single sources of truth. The income `+` prefix is applied at display layer only (UI-SPEC Color rule — the single sanctioned sign-styling location).

### apiFetch client
**Source:** `frontend/src/lib/api/client.ts:13-45`
All frontend requests go through `apiFetch` (Bearer header + 401→refresh→retry). Never raw `fetch` in hooks.

### Error/feedback house style
**Source:** `AccountsPage.tsx:90-137` (try/catch on every mutating handler → snackbar), `285-300` (Snackbar+Alert with optional Undo action), `302-320` (distinct loading/error states), `common:genericError` fallback copy.

### Test fixtures
**Source:** `backend/conftest.py:37-53` (`api_client`, `alice`, `bob`), `useAccounts.test.ts:14-30` (QueryClient wrapper + auth-store seeding + fetch spy).

## No Analog Found

Files/pieces with no close match — planner must take code from RESEARCH.md, not the repo:

| Piece | Role | Data Flow | Follow | Reason |
|-------|------|-----------|--------|--------|
| `backend/apps/accounting/services.py` (create/update/delete_transfer) | service | atomic multi-row write | **RESEARCH.md Pattern 3** | No service layer or multi-row atomic write exists anywhere; only the general `transaction.atomic` idiom is documented, never used in repo code |
| `/api/transactions/summary/` action + `AccountViewSet` balance annotation | controller (aggregate) | request-response (read aggregate) | **RESEARCH.md Pattern 5** | No aggregate/annotate endpoint exists; all Phase 1–3 endpoints are row CRUD. Pitfall 4 (`.order_by()` after `.values()`) is non-negotiable |
| `OwnedPrimaryKeyRelatedField` | serializer field | request-response | **RESEARCH.md Pattern 2** | No existing serializer declares an owned-FK field; Phase 3 serializers have no FKs at all |
| `useTransactions` list query | hook | infinite pagination | **RESEARCH.md Pattern 7** | Both existing hooks use exhaust-all-pages loops, which RESEARCH explicitly forbids for the unbounded ledger (Pitfall 7); no `useInfiniteQuery` exists in the repo |
| `apiDate.ts` + all date-picker form/filter fields | utility + component | transform | **RESEARCH.md Pattern 6** | `react-multi-date-picker` is installed but has zero consumers; only `useCalendarConfig` (config, no conversion) exists from Phase 2 |
| `SummarySection.tsx` report rendering | component | read-only aggregate display | **RESEARCH.md Pattern 5 response shape + UI-SPEC §2b** | No report/visualization component exists; per-currency grouping + proportion bars are new |
| `ProtectedError`→409 destroy mixin | controller mixin | request-response | **RESEARCH.md Pitfall 1** | No destroy override exists; Phase 3's delete path is unaware of PROTECT |

## Metadata

**Analog search scope:** `backend/apps/core/`, `backend/apps/accounting/` (+ tests), `backend/api/`, `backend/conftest.py`, `frontend/src/lib/{api,date,money,currency}/`, `frontend/src/features/{accounts,categories,locale}/`, `frontend/src/app/`, `frontend/src/i18n/`
**Files scanned:** 24 read in full (all ≤ 370 lines), plus directory listings and grep for picker usage / i18n registration
**Pattern extraction date:** 2026-07-13
**Skills directories:** none exist (`.claude/skills/`, `.agents/skills/` both absent — consistent with RESEARCH.md's verification)
