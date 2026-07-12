# Phase 3: Accounts & Categories - Pattern Map

**Mapped:** 2026-07-12
**Files analyzed:** 24 (new/modified)
**Analogs found:** 22 / 24 (2 net-new with no direct analog — `formatMoney.ts` and settings config change)

**Precedent note:** `Account`/`Category` are the FIRST real domain models built on `OwnedModel`/`OwnedModelViewSet`/`OwnedModelAdmin` (Phase 1's `ExampleOwnedRecord` is an explicitly-throwaway fixture proving the chain works, not a product feature). This mapping is the load-bearing precedent every later phase (Transactions, Cheques, Assets) will copy — treat the excerpts below as the canonical shape, not just "an example."

Also net-new: a Django app doesn't yet exist for this domain. `backend/apps/core` and `backend/apps/users` are the only two apps currently in `INSTALLED_APPS` (`backend/config/settings/base.py:40-41`). This phase must create a new app (suggested name: `apps.accounting` or `apps.accounts` — planner's call; `apps.accounts` risks name confusion with the `Account` model living inside an app called `accounts` containing an unrelated `User`-adjacent concept, so `apps.accounting` is recommended) and add it to `INSTALLED_APPS`.

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `backend/apps/accounting/models.py` (`Account`, `Category`) | model | CRUD | `backend/apps/core/models.py` (`OwnedModel`) + `backend/apps/users/models.py` (`CURRENCY_CHOICES`) | exact (base) / reuse (choices) |
| `backend/apps/accounting/migrations/0001_initial.py` | migration | CRUD | `backend/apps/core/migrations/0001_initial.py` | exact |
| `backend/apps/accounting/serializers.py` | serializer | request-response | `backend/apps/core/serializers.py` (`ExampleOwnedRecordSerializer`) | exact |
| `backend/apps/accounting/viewsets.py` | controller | CRUD | `backend/apps/core/viewsets.py` (`OwnedModelViewSet`/`ExampleOwnedRecordViewSet`) | exact |
| `backend/apps/accounting/admin.py` | config | CRUD | `backend/apps/core/admin.py` (`OwnedModelAdmin`) + `backend/apps/users/admin.py` (registration style) | exact |
| `backend/apps/accounting/apps.py` | config | n/a | `backend/apps/core/apps.py` | exact |
| `backend/config/settings/base.py` (INSTALLED_APPS edit) | config | n/a | existing `INSTALLED_APPS` list | exact (edit only) |
| `backend/api/urls.py` (router registrations edit) | route | request-response | existing router registration for `example-owned-records` | exact |
| `backend/apps/accounting/tests/test_account_isolation.py` | test | CRUD | `backend/apps/core/tests/test_isolation.py` | exact (explicit template, see docstring) |
| `backend/apps/accounting/tests/test_category_isolation.py` | test | CRUD | `backend/apps/core/tests/test_isolation.py` | exact (explicit template) |
| `backend/apps/accounting/tests/test_accounts_api.py` (CRUD + archive/unarchive + currency validation) | test | CRUD | `backend/apps/users/tests/test_settings.py` (validation-rejection style) + isolation test's fixtures | role-match |
| `backend/apps/accounting/tests/test_categories_api.py` (CRUD + expense/income split + delete) | test | CRUD | `backend/apps/users/tests/test_settings.py` | role-match |
| `frontend/src/lib/api/useAccounts.ts` | hook | CRUD | `frontend/src/lib/api/useUserSettings.ts` | role-match (query+mutation shape identical; CRUD list vs. singleton PATCH) |
| `frontend/src/lib/api/useCategories.ts` | hook | CRUD | `frontend/src/lib/api/useUserSettings.ts` | role-match |
| `frontend/src/lib/money/formatMoney.ts` | utility | transform | `frontend/src/lib/date/persianDigits.ts` (digit-transform utility shape) | partial (no money analog exists; digit-normalization utility is the closest shape) |
| `frontend/src/lib/money/formatMoney.test.ts` | test | transform | `frontend/src/lib/date/persianDigits.test.ts` | partial |
| `frontend/src/features/accounts/AccountsPage.tsx` | component | CRUD | `frontend/src/features/settings/SettingsPage.tsx` | role-match (singleton-form vs. list+dialog CRUD, but form/dirty/snackbar pattern identical) |
| `frontend/src/features/accounts/AccountsPage.test.tsx` | test | CRUD | `frontend/src/features/settings/SettingsPage.test.tsx` | role-match |
| `frontend/src/features/categories/CategoriesPage.tsx` | component | CRUD | `frontend/src/features/settings/SettingsPage.tsx` (form/dialog mechanics) + `AccountsPage.tsx` (list+dialog CRUD shape, once built in the same phase) | role-match |
| `frontend/src/features/categories/CategoriesPage.test.tsx` | test | CRUD | `frontend/src/features/settings/SettingsPage.test.tsx` | role-match |
| `frontend/src/app/AppBar.tsx` (modified: gear→hamburger, add Accounts/Categories items) | component | request-response | itself (existing file, extended not replaced) | exact |
| `frontend/src/app/AppBar.test.tsx` (modified) | test | request-response | itself (existing file) | exact |
| `frontend/src/app/Router.tsx` (modified: add `/accounts`, `/categories` routes) | route | request-response | itself (existing `/settings` `ProtectedRoute` entry) | exact |
| `frontend/src/i18n/index.ts` (modified: register new namespaces) + `locales/{en,fa}/accounts.json`, `locales/{en,fa}/categories.json` | config/i18n | n/a | itself (existing `settings` namespace registration) | exact |

## Pattern Assignments

### `backend/apps/accounting/models.py` (model, CRUD)

**Analogs:** `backend/apps/core/models.py` (base class + precedent-setting docstring) and `backend/apps/users/models.py` (choices-reuse convention)

**OwnedModel inheritance pattern** (`backend/apps/core/models.py:24-57`):
```python
class OwnedModel(models.Model):
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="+",
        db_index=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = OwnedManager()

    class Meta:
        abstract = True
```
`Account`/`Category` MUST subclass this directly — do not redeclare `owner`/`created_at`/`updated_at`. The `ExampleOwnedRecord` model at the bottom of the same file (lines 59-68) is the template for how a concrete subclass looks:
```python
class ExampleOwnedRecord(OwnedModel):
    label = models.CharField(max_length=100)

    def __str__(self):
        return self.label
```
Follow this exact shape for `Account`(`name`, `currency`, `opening_balance`, `is_archived`) and `Category`(`name`, `type` or two subclasses per D-03 — Claude's discretion).

**Currency choices reuse pattern** (`backend/apps/users/models.py:54-59`, per D-02 — import, do not duplicate):
```python
CURRENCY_CHOICES = [
    ("IRR", "Iranian Rial"),
    ("USD", "US Dollar"),
    ("EUR", "Euro"),
    ("XAU", "Gold (troy ounce equivalent)"),
]
```
`Account.currency` should be `models.CharField(max_length=10, choices=CURRENCY_CHOICES)` — import `CURRENCY_CHOICES` from `apps.users.models`, matching `UserSettings.default_currency`'s own declaration one line below the tuple (`apps/users/models.py:66-68`). No new enum, no duplicate tuple.

**Money field convention (PITFALLS.md, reiterated in CONTEXT.md D-01):** `opening_balance` must be `models.DecimalField(max_digits=..., decimal_places=...)`, never `FloatField`/`IntegerField`. No existing model in this codebase yet declares a money `DecimalField` to copy verbatim — this is itself a new precedent; pick `decimal_places` consistent with the UI-SPEC's per-currency display table (IRR=0, USD/EUR=2, XAU=3) if a single fixed `decimal_places` is used across currencies, use the maximum (3) to avoid truncation, per UI-SPEC's explicit warning at line 117 to reconcile the display precision table against whatever `decimal_places` is actually chosen.

**Archiving flag (D-04):** plain boolean, no new pattern needed: `is_archived = models.BooleanField(default=False)`.

---

### `backend/apps/accounting/migrations/0001_initial.py` (migration, CRUD)

**Analog:** `backend/apps/core/migrations/0001_initial.py` (lines 1-30, full file)

Structure to replicate: `swappable_dependency(settings.AUTH_USER_MODEL)` in `dependencies`, `CreateModel` per model with `id`/`created_at`/`updated_at`/`owner` (`ForeignKey(on_delete=CASCADE, related_name='+', to=settings.AUTH_USER_MODEL)`) plus the model-specific fields, `options={'abstract': False}`. Generate via `manage.py makemigrations`, don't hand-write — but this is the shape to expect/verify in review.

---

### `backend/apps/accounting/serializers.py` (serializer, request-response)

**Analog:** `backend/apps/core/serializers.py` (full file, lines 1-10)
```python
class ExampleOwnedRecordSerializer(serializers.ModelSerializer):
    class Meta:
        model = ExampleOwnedRecord
        fields = ["id", "label", "owner", "created_at", "updated_at"]
        read_only_fields = ["owner"]
```
Follow exactly: `ModelSerializer`, explicit `fields` list including `id`, `owner`, `created_at`, `updated_at`, and `read_only_fields = ["owner"]` (owner is always set server-side via `perform_create`, never client-supplied — see viewset pattern below). For `Account`, additionally consider whether `opening_balance` should be `read_only=True` in an update-only serializer variant, or validated as create-only at the view/serializer level per UI-SPEC's "opening balance not editable after creation" rule (D-01) — `apps/users/serializers.py`'s narrower "expose only these fields" convention (lines 1-11, deliberately omitting `id`/`user`) is a secondary reference for "keep the surface area to exactly what the client needs."

---

### `backend/apps/accounting/viewsets.py` (controller, CRUD)

**Analog:** `backend/apps/core/viewsets.py` (full file, lines 1-27) — this is the mandatory base, not optional inspiration.
```python
class OwnedModelViewSet(viewsets.ModelViewSet):
    permission_classes = [permissions.IsAuthenticated, IsOwner]

    def get_queryset(self):
        return super().get_queryset().for_user(self.request.user)

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user)


class ExampleOwnedRecordViewSet(OwnedModelViewSet):
    queryset = ExampleOwnedRecord.objects.all()
    serializer_class = ExampleOwnedRecordSerializer
```
`AccountViewSet`/`CategoryViewSet` (or split `ExpenseCategoryViewSet`/`IncomeCategoryViewSet` if two models chosen per D-03's discretion) subclass `OwnedModelViewSet` from `apps.core.viewsets` and set ONLY `queryset`/`serializer_class` — never override `get_queryset`/`perform_create` to re-add owner filtering (that would be redundant with, and risks masking bugs in, the base class). For archive/unarchive: add a custom `@action(detail=True, methods=["post"])` (e.g. `archive`/`unarchive`) rather than exposing `is_archived` as a bare PATCH-able field if the UI-SPEC's row-toggle semantics (Undo action, distinct feedback strings) are best served by dedicated endpoints — planner's call, but if using plain PATCH, no new pattern is needed beyond what `ModelSerializer` already provides.

---

### `backend/apps/accounting/admin.py` (config, CRUD)

**Analogs:** `backend/apps/core/admin.py` (`OwnedModelAdmin`, lines 21-58) and `backend/apps/users/admin.py` (registration + docstring style, full file lines 1-69)

```python
class OwnedModelAdmin(admin.ModelAdmin):
    owner_scoped_fk_fields: tuple[str, ...] = ()

    def get_list_display(self, request):
        base = super().get_list_display(request)
        return tuple(base) + ("owner",) if "owner" not in base else base

    def formfield_for_foreignkey(self, db_field, request, **kwargs):
        ...  # scopes owner-relation FK dropdowns on edit view

    def save_model(self, request, obj, form, change):
        ...  # rejects cross-owner FK inconsistency on both add and edit
```
`Account`/`Category` admin classes MUST subclass `OwnedModelAdmin` (imported from `apps.core.admin`), never bare `admin.ModelAdmin` — per this file's own docstring mandate (lines 27-30) and per `01-05-PLAN.md` threat T-01-04 referenced in `03-CONTEXT.md`. Neither `Account` nor `Category` currently has any owner-scoped FK to another owned model, so `owner_scoped_fk_fields = ()` (the default) is likely correct as-is — set it only if a genuine cross-model FK is introduced.

**Registration pattern** (`backend/apps/users/admin.py:67-68`):
```python
admin_site.register(User, UserAdmin)
admin_site.register(UserSettings, UserSettingsAdmin)
```
Register against the imported `admin_site` (`from apps.core.admin import admin_site`), never `django.contrib.admin.site` — this is what keeps registrations superuser-gated via `SuperuserAdminSite`.

---

### `backend/api/urls.py` (route, request-response)

**Analog:** itself, existing router pattern (full file, lines 1-19)
```python
router = DefaultRouter()
router.register(
    "_internal/example-owned-records",
    ExampleOwnedRecordViewSet,
    basename="example-owned-record",
)
```
Add `router.register("accounts", AccountViewSet, basename="account")` and `router.register("expense-categories", ExpenseCategoryViewSet, ...)` / `router.register("income-categories", IncomeCategoryViewSet, ...)` (or `router.register("categories", CategoryViewSet, ...)` with a `type` query-param filter, depending on the one- vs. two-model discretion call) alongside the existing registrations — `urlpatterns = router.urls + [...]` structure unchanged.

---

### `backend/apps/accounting/tests/test_account_isolation.py` / `test_category_isolation.py` (test, CRUD)

**Analog:** `backend/apps/core/tests/test_isolation.py` (full file, lines 1-77) — **this file's own docstring (lines 6-11) explicitly names itself the canonical template for every later OwnedModel, this phase included.**

Copy the exact structure per model:
```python
@pytest.mark.django_db
class TestAccountIsolation:
    def setup_method(self):
        self.alice = User.objects.create_user(email="alice-iso@example.com", password="alice-iso-pw-1", is_active=True)
        self.bob = User.objects.create_user(email="bob-iso@example.com", password="bob-iso-pw-1", is_active=True)
        self.alice_account = Account.objects.create(owner=self.alice, name="Alice's checking", currency="IRR", opening_balance="0")
        self.bob_account = Account.objects.create(owner=self.bob, name="Bob's checking", currency="IRR", opening_balance="0")

    def test_list_returns_only_own_rows(self): ...        # 200, own IDs only
    def test_cannot_retrieve_other_users_object_by_guessed_id(self): ...   # 404, not 403
    def test_cannot_update_other_users_object_by_guessed_id(self): ...    # 404, unchanged
    def test_cannot_delete_other_users_object_by_guessed_id(self): ...    # 404, still exists
    def test_owned_queryset_for_user_excludes_other_users_rows(self): ...  # ORM-level .for_user()
```
Uses `APIClient().force_authenticate()`, never real JWT login (isolation logic is orthogonal to auth). Prefer the shared `alice`/`bob`/`api_client` fixtures from `backend/conftest.py` (lines 37-53) over inline `setup_method` user creation where convenient — `test_isolation.py` predates those fixtures; `test_settings.py` (below) is the more current fixture-based style to prefer for net-new tests.

---

### `backend/apps/accounting/tests/test_accounts_api.py` / `test_categories_api.py` (test, CRUD)

**Analog:** `backend/apps/users/tests/test_settings.py` (full file, lines 1-62) — current fixture-based style (`api_client`, `alice` from `conftest.py`, not inline `setup_method`).

```python
SETTINGS_URL = "/api/users/me/settings/"

@pytest.mark.django_db
class TestUserSettingsView:
    def test_get_returns_own_settings(self, api_client, alice):
        api_client.force_authenticate(alice)
        resp = api_client.get(SETTINGS_URL)
        assert resp.status_code == 200
        ...

    def test_invalid_default_currency_rejected(self, api_client, alice):
        api_client.force_authenticate(alice)
        resp = api_client.patch(SETTINGS_URL, {"default_currency": "GBP"}, format="json")
        assert resp.status_code == 400

    def test_requires_authentication(self, api_client):
        resp = api_client.get(SETTINGS_URL)
        assert resp.status_code == 401
```
Apply this shape to CRUD-specific behavior beyond isolation: currency-choice validation rejection (`400` for invalid currency code — same test as `test_invalid_default_currency_rejected`, reused against `Account.currency`), archive/unarchive action round-trip, opening-balance-immutable-on-edit assertion (PATCH attempting to change `opening_balance` after creation should either be silently ignored — if `read_only` — or rejected, per whichever serializer approach is chosen), and category delete (hard delete, since Categories have no archive concept per UI-SPEC — verify 204 + `DoesNotExist` after).

---

### `frontend/src/lib/api/useAccounts.ts` / `useCategories.ts` (hook, CRUD)

**Analog:** `frontend/src/lib/api/useUserSettings.ts` (full file, lines 1-39)

```typescript
const SETTINGS_PATH = "/api/users/me/settings/";
const SETTINGS_QUERY_KEY = ["user-settings"] as const;

export function useUserSettingsQuery() {
  return useQuery({
    queryKey: SETTINGS_QUERY_KEY,
    queryFn: async (): Promise<UserSettings> => {
      const res = await apiFetch(SETTINGS_PATH);
      if (!res.ok) throw new Error("Failed to load settings");
      return res.json();
    },
  });
}

export function useUpdateUserSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (patch: Partial<UserSettings>): Promise<UserSettings> => {
      const res = await apiFetch(SETTINGS_PATH, { method: "PATCH", body: JSON.stringify(patch) });
      if (!res.ok) throw new Error("Failed to save settings");
      return res.json();
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: SETTINGS_QUERY_KEY }); },
  });
}
```
Same shape, extended to full CRUD: `useAccountsQuery()` (GET list), `useCreateAccount()`/`useUpdateAccount()`/`useArchiveAccount()`/`useUnarchiveAccount()` mutations, each `apiFetch`-based, each invalidating `["accounts"]` on success. `apiFetch` (`frontend/src/lib/api/client.ts`, full file lines 1-45) is the mandatory fetch wrapper for all API calls — never call `fetch()` directly — it handles bearer-token attachment and silent 401 refresh-and-retry.

---

### `frontend/src/lib/money/formatMoney.ts` (utility, transform)

**No direct analog** — first money-formatting utility in the codebase. Closest shape reference: `frontend/src/lib/date/persianDigits.ts` (full file, lines 1-14) for the "hand-rolled digit-transform, no `Number()`/`Intl` coercion" convention:
```typescript
export function toPersianDigits(input: string | number): string {
  return String(input).replace(/[0-9]/g, (d) => PERSIAN_DIGITS[Number(d)]);
}

export function toEnglishDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}
```
`formatMoney(value, currencyCode, locale)` must reuse these two functions directly (import from `../date/persianDigits`) for the final digit-rendering step in `fa`, per UI-SPEC line 27 — and must never call `Number()`/`parseFloat()`/`toLocaleString()` on the decimal string, doing thousands-grouping via regex on the string itself instead (per PITFALLS.md Pitfall 1, reiterated in UI-SPEC).

**Test analog:** `frontend/src/lib/date/persianDigits.test.ts` — plain Vitest unit tests, no React rendering, table-driven input/output assertions per currency/locale combination from the UI-SPEC's display table (lines 109-116).

---

### `frontend/src/features/accounts/AccountsPage.tsx` (component, CRUD)

**Analog:** `frontend/src/features/settings/SettingsPage.tsx` (full file, lines 1-105)

**Imports pattern** (lines 1-9):
```typescript
import { useEffect, useState } from "react";
import {
  Container, Paper, Typography, Box, Select, MenuItem, ToggleButtonGroup,
  ToggleButton, Button, Snackbar, Alert,
} from "@mui/material";
import { useTranslation } from "react-i18next";
import { useForm, Controller } from "react-hook-form";
import { useUserSettingsQuery, useUpdateUserSettings, type UserSettings } from "../../lib/api/useUserSettings";
```
Follow the same import grouping (MUI components destructured from `@mui/material` in one block, `react-i18next`, `react-hook-form`, then local hook imports) — for `AccountsPage`, additionally import `Dialog`, `DialogTitle`, `DialogContent`, `DialogActions`, `Chip`, `IconButton`, `Switch`, `Tooltip` (dialog/row/toggle affordances the Settings page doesn't need).

**Dirty-gated save + Snackbar feedback pattern** (lines 27-43, 87-101):
```typescript
const { control, handleSubmit, reset, formState: { isDirty } } = useForm<...>({ defaultValues: {...} });

useEffect(() => {
  if (data) reset({ ...fields from data });
}, [data, reset]);

const onSubmit = handleSubmit(async (values) => {
  try {
    const updated = await updateSettings.mutateAsync(values);
    reset({ ...updated fields });
    setSnackbar({ open: true, severity: "success" });
  } catch {
    setSnackbar({ open: true, severity: "error" });
  }
});
```
```jsx
<Button variant="contained" disabled={!isDirty} onClick={onSubmit}>{t("settings:saveButton")}</Button>

<Snackbar open={snackbar.open} autoHideDuration={4000} onClose={...}>
  <Alert severity={snackbar.severity}>
    {snackbar.severity === "success" ? t(...) : t(...)}
  </Alert>
</Snackbar>
```
Reuse this exact dirty-gate + try/catch/mutateAsync + Snackbar shape for the Add/Edit Account `Dialog`'s form (one `useForm` instance per open dialog, or a single instance reset on open/close — planner's call), and again independently for the page-level archive/unarchive row actions (each triggers its own mutation + Snackbar, no shared form state needed there since there's no dirty-gating on a single-click archive toggle).

**Currency `Select` reuse** (lines 11-16, 73-84) — literally reuse the `CURRENCY_OPTIONS` array and rendering shape for the Add/Edit Account dialog's Currency field, do not redeclare a second copy:
```typescript
const CURRENCY_OPTIONS = [
  { code: "IRR", labelKey: "settings:currencyIRR" },
  { code: "USD", labelKey: "settings:currencyUSD" },
  { code: "EUR", labelKey: "settings:currencyEUR" },
  { code: "XAU", labelKey: "settings:currencyXAU" },
] as const;
```
Either import this constant from `SettingsPage.tsx` (if exported) or hoist it to a shared module (e.g. `frontend/src/lib/currency/currencyOptions.ts`) — per D-02's "reuse, don't duplicate" instruction, now applying at the frontend layer too.

**Container/heading convention** (lines 46-47): `Container maxWidth="sm"` + `sx={{ py: 3 }}` (the `lg`/24px vertical padding token) + `Typography variant="h4" gutterBottom` page heading — reuse verbatim for `AccountsPage`. `CategoriesPage` uses `maxWidth="md"` instead per UI-SPEC line 159 (wider, for the two-column layout) — the one deliberate deviation from this analog.

---

### `frontend/src/features/accounts/AccountsPage.test.tsx` / `CategoriesPage.test.tsx` (test, CRUD)

**Analog:** `frontend/src/features/settings/SettingsPage.test.tsx` (full file, lines 1-49)

```typescript
function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <SettingsPage />
        </LocaleProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  useAuthStore.setState({ accessToken: "fake-token", status: "authenticated" });
  vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({...}), { status: 200 }));
});
```
Same render-wrapper stack (`QueryClientProvider` → `I18nextProvider` → `LocaleProvider` → page component), same `vi.spyOn(globalThis, "fetch")` mocking approach (never mock `apiFetch` directly — mock the underlying `fetch` so the real wrapper logic still runs), same `retry: false` QueryClient option to avoid slow retry-loop test hangs. Extend with `userEvent` interactions for dialog open/fill/submit and archive/unarchive toggling, following the existing `userEvent.setup()` + `await user.click(...)` pattern already used in `SettingsPage.test.tsx` (lines 37-41).

---

### `frontend/src/app/AppBar.tsx` (component, request-response — modified)

**Analog:** itself, existing file (full file, lines 1-49)

```typescript
import SettingsIcon from "@mui/icons-material/Settings";
...
<IconButton aria-label={t("settingsMenuLabel")} onClick={(e) => setAnchorEl(e.currentTarget)} sx={{ width: 44, height: 44 }}>
  <SettingsIcon />
</IconButton>
<Menu anchorEl={anchorEl} open={!!anchorEl} onClose={() => setAnchorEl(null)}>
  <MenuItem onClick={() => { setAnchorEl(null); navigate("/settings"); }}>{t("settingsMenuItem")}</MenuItem>
  <MenuItem onClick={handleSignOut}>{t("signOut")}</MenuItem>
</Menu>
```
Per UI-SPEC lines 125-131: swap `SettingsIcon` import for `MenuIcon` (`@mui/icons-material/Menu`), keep `sx={{ width: 44, height: 44 }}` unchanged, rename the `settingsMenuLabel` i18n key's **value** (not necessarily the key) to "Open menu"/"باز کردن منو", and insert two new `MenuItem`s (Accounts, Categories) above the existing Settings item, then a `<Divider />` before Sign out:
```jsx
<Menu anchorEl={anchorEl} open={!!anchorEl} onClose={() => setAnchorEl(null)}>
  <MenuItem onClick={() => { setAnchorEl(null); navigate("/accounts"); }}>{t("accountsMenuItem")}</MenuItem>
  <MenuItem onClick={() => { setAnchorEl(null); navigate("/categories"); }}>{t("categoriesMenuItem")}</MenuItem>
  <MenuItem onClick={() => { setAnchorEl(null); navigate("/settings"); }}>{t("settingsMenuItem")}</MenuItem>
  <Divider />
  <MenuItem onClick={handleSignOut}>{t("signOut")}</MenuItem>
</Menu>
```
`AppBar.test.tsx` (lines 20-33) must be updated in lockstep: the `getByLabelText(/open settings menu/i)` assertion becomes `/open menu/i`, and new assertions for the Accounts/Categories menu items should follow the same `getByRole`/`getByLabelText` query style already used.

---

### `frontend/src/app/Router.tsx` (route, request-response — modified)

**Analog:** itself, existing `/settings` route (lines 17-21)
```jsx
<Route
  path="/settings"
  element={<ProtectedRoute><SettingsPage /></ProtectedRoute>}
/>
```
Add identical `ProtectedRoute`-wrapped entries for `/accounts` and `/categories`, importing `AccountsPage`/`CategoriesPage` the same way `SettingsPage` is imported at the top of the file (line 6).

---

### i18n additions (`frontend/src/i18n/index.ts`, `locales/{en,fa}/{accounts,categories}.json`) (config, n/a — modified/new)

**Analog:** `frontend/src/i18n/index.ts` (full file, lines 1-33) and `locales/en/settings.json` (full file, lines 1-15)

```typescript
import enSettings from "./locales/en/settings.json";
...
i18n.use(...).init({
  resources: {
    en: { common: enCommon, settings: enSettings, auth: enAuth },
    fa: { common: faCommon, settings: faSettings, auth: faAuth },
  },
  ns: ["common", "settings", "auth"],
  ...
});
```
Add `accounts` and `categories` (or a single combined namespace — planner's discretion, though separate namespaces matches the existing one-namespace-per-feature convention) to both the import block and the `resources`/`ns` arrays, following the exact same 4-space JSON structure as `settings.json` (flat key→string map, no nesting except `common.json`'s one precedent of a nested `languageToggle` object for a tightly-grouped cluster — not needed here). Populate every string from the UI-SPEC's Copywriting Contract table (lines 194-248) verbatim, both locales. The `settingsMenuLabel`/`settingsMenuItem`/`signOut` keys already live in `common.json` (lines 4-6) — add `accountsMenuItem`/`categoriesMenuItem` there too, matching that existing home for nav-menu strings, rather than introducing them into the new feature namespaces.

## Shared Patterns

### OwnedModel → OwnedModelViewSet → OwnedModelAdmin chain (mandatory, all backend files)
**Source:** `backend/apps/core/models.py`, `backend/apps/core/viewsets.py`, `backend/apps/core/admin.py`
**Apply to:** `Account`, `Category` models, viewsets, and admin registrations without exception. No custom `get_queryset`/`perform_create` override needed or wanted in the concrete viewsets — the base class already does it. No bare `admin.ModelAdmin` — always `OwnedModelAdmin`, always registered on the imported `admin_site`, never `django.contrib.admin.site`.

### Object-level permission (`IsOwner`)
**Source:** `backend/apps/core/permissions.py` (full file, lines 1-10)
```python
class IsOwner(BasePermission):
    def has_object_permission(self, request, view, obj):
        return getattr(obj, "owner_id", None) == request.user.id
```
Already wired into `OwnedModelViewSet.permission_classes` — no direct action needed in new files, just confirms why `permission_classes` should never be overridden on `AccountViewSet`/`CategoryViewSet`.

### `apiFetch` wrapper (all frontend API calls)
**Source:** `frontend/src/lib/api/client.ts` (full file, lines 1-45)
**Apply to:** `useAccounts.ts`, `useCategories.ts` — every request goes through `apiFetch(path, init)`, never raw `fetch()`. Handles bearer token attachment + silent 401 refresh-and-retry automatically.

### Dirty-gated form + Snackbar feedback (all frontend CRUD dialogs/forms)
**Source:** `frontend/src/features/settings/SettingsPage.tsx` (lines 27-43, 87-101)
**Apply to:** Add/Edit Account dialog, Add/Edit Category dialog, and (in simplified single-action form) archive/unarchive/delete confirmations. `react-hook-form`'s `formState.isDirty` gates the primary action button's `disabled` state on **edit**; on **create**, gate on required-field presence instead (per UI-SPEC lines 148, 172 — "disabled until Name + Currency + valid Opening balance are all present" for create vs. "disabled until dirty" for edit — these are two different gating conditions, don't conflate them).

### Currency options array (`CURRENCY_OPTIONS`)
**Source:** `frontend/src/features/settings/SettingsPage.tsx` (lines 11-16)
**Apply to:** Add/Edit Account dialog's Currency `Select` — reuse the exact same array (hoist to a shared module if not already exported), never re-declare a second copy of the 4-option list, per D-02.

### Digit-normalization utilities (`toPersianDigits`/`toEnglishDigits`)
**Source:** `frontend/src/lib/date/persianDigits.ts` (full file, lines 1-14)
**Apply to:** `formatMoney.ts` (final digit rendering in `fa`) and the Opening Balance input field's `onChange` handler (normalize Persian/Arabic-Indic input to ASCII before regex validation, per UI-SPEC line 106).

### `Container`/heading/spacing conventions
**Source:** `frontend/src/features/settings/SettingsPage.tsx` (lines 46-47)
**Apply to:** `AccountsPage` (`maxWidth="sm"`), `CategoriesPage` (`maxWidth="md"` per UI-SPEC deviation), both using `sx={{ py: 3 }}` and `Typography variant="h4" gutterBottom` for the page heading.

### Test render-wrapper stack + fetch mocking
**Source:** `frontend/src/features/settings/SettingsPage.test.tsx` (lines 11-33)
**Apply to:** `AccountsPage.test.tsx`, `CategoriesPage.test.tsx` — `QueryClientProvider` (with `retry: false`) → `I18nextProvider` → `LocaleProvider` → page; mock `globalThis.fetch` via `vi.spyOn`, never mock `apiFetch` itself.

## No Analog Found

| File | Role | Data Flow | Reason |
|---|---|---|---|
| `frontend/src/lib/money/formatMoney.ts` | utility | transform | First money-formatting utility in the codebase; no prior file formats Decimal-as-string values for display. Closest available shape is `persianDigits.ts`'s hand-rolled-transform convention (used as a partial analog above), and RESEARCH/PITFALLS.md's "never coerce to float" guidance substitutes for a missing code analog. |
| `backend/apps/accounting/` (new Django app itself: `apps.py`, `__init__.py`, `INSTALLED_APPS` edit) | config | n/a | No prior phase has added a third app beyond `core`/`users` — `apps/core/apps.py` is the structural template (trivial `AppConfig` subclass) but there is no "how to wire a new domain app into `INSTALLED_APPS`" precedent to point to beyond the two existing entries at `backend/config/settings/base.py:40-41`. |

## Metadata

**Analog search scope:** `backend/apps/core/`, `backend/apps/users/`, `backend/api/`, `backend/config/settings/`, `backend/conftest.py`, `frontend/src/features/settings/`, `frontend/src/features/locale/`, `frontend/src/lib/api/`, `frontend/src/lib/date/`, `frontend/src/app/`, `frontend/src/i18n/`
**Files scanned:** ~25 read in full (all small enough for single-pass reads, no file exceeded ~110 lines)
**Pattern extraction date:** 2026-07-12
