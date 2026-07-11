# Phase 2: Locale, Calendar & RTL Foundation - Pattern Map

**Mapped:** 2026-07-11
**Files analyzed:** 34 (10 backend, 24 frontend)
**Analogs found:** 22 / 34 (backend: strong in-repo analogs for all 10; frontend: in-repo analogs only for the 2 modified placeholder files + config files — the other 22 frontend files are genuinely new architecture with no in-repo precedent, RESEARCH.md's Code Examples section is the authoritative source for those)

## Summary of codebase state

Confirmed via direct reads: `backend/apps/users/` currently has **no** `serializers.py` and **no** `views.py` — both are new files this phase creates (not modifications). `backend/apps/users/urls.py` is NOT modified this phase (RESEARCH.md's code example mounts the new endpoint in `backend/api/urls.py` instead, since it's a users-domain resource under `/api/`, not an auth-lifecycle route under `/api/auth/`). No `choices=` precedent exists anywhere in the current codebase (`grep choices=` across `backend/` returned nothing outside migrations) — the `UserSettings` field constraints this phase adds are the first instance of this pattern, so follow RESEARCH.md's Code Examples section directly rather than an in-repo analog.

The frontend has **zero** existing architecture beyond a two-file placeholder (`App.tsx`, `main.tsx`) and a bare `package.json`/`vite.config.ts`/`tsconfig.json` (react + react-dom + vite + typescript only — no MUI, no i18n, no router, no test runner). Every frontend file this phase creates is genuinely new; there is no closer in-repo analog than RESEARCH.md's own fully-worked Code Examples, which are marked HIGH confidence (verified against official MUI/React Router docs on 2026-07-12). Treat RESEARCH.md's Pattern 1/2/3 code blocks as the analog for all frontend files below.

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `backend/apps/users/models.py` (modify: add `choices=`) | model | CRUD | `backend/apps/users/models.py` itself (existing `UserSettings`/`User`) | exact (self) — no in-repo `choices=` precedent exists |
| `backend/apps/users/serializers.py` (new) | serializer | CRUD | `backend/apps/core/serializers.py` (`ExampleOwnedRecordSerializer`) | role-match |
| `backend/apps/users/views.py` (new: `UserSettingsView`) | controller | request-response (singleton get/update, not list/create) | `backend/apps/users/auth_views.py` (permission/authentication conventions) + `backend/apps/core/viewsets.py` (contrast: why NOT `OwnedModelViewSet`) | role-match (conventions) / explicit-contrast (structure) |
| `backend/api/urls.py` (modify: add settings path) | route | request-response | `backend/apps/users/urls.py` (`path(...)` style, not router.register) | exact (path-based registration pattern) |
| `backend/apps/core/dates.py` (new) | utility | transform | none in-repo | no analog — use RESEARCH.md Pattern 2 code verbatim |
| `backend/apps/core/serializer_fields.py` (new: `JalaliDateField`) | utility (DRF field) | transform | `backend/apps/core/serializers.py` (DRF import/module conventions only) | partial — structure from RESEARCH.md, DRF field boilerplate from `serializers.py` |
| `backend/apps/core/tests/test_dates.py` (new) | test | transform (unit) | `backend/apps/core/tests/test_isolation.py` (file structure, module docstring convention, `apps.core.X` import style) | role-match (structure), data-flow differs (unit vs integration — no `django_db`/`APIClient` needed) |
| `backend/apps/users/tests/test_settings.py` (new) | test | request-response (integration) | `backend/apps/core/tests/test_isolation.py` (class-based `TestX` grouping, `setup_method`, URL constants) + `backend/conftest.py` (`alice`/`bob`/`api_client` fixtures) + `backend/apps/users/tests/test_login_logout.py` (function-based alternative style) | exact (isolation.py structure) / exact (conftest fixtures) |
| `backend/apps/users/tests/factories.py` (no change needed) | test-support | — | itself — `UserSettingsFactory` already accepts arbitrary field kwargs (`locale=`, `calendar_pref=`, `default_currency=`) via factory_boy's default kwarg passthrough even though only `user` is explicitly declared | exact (no modification required, confirmed) |
| `frontend/package.json` (modify) | config | — | itself (current 5-dependency placeholder) | exact (self) — new deps enumerated in RESEARCH.md Installation block |
| `frontend/vite.config.ts` (modify: add `test` block or new `vitest.config.ts`) | config | — | itself | exact (self) |
| `frontend/src/main.tsx` (modify) | config/bootstrap | — | itself (current placeholder) | exact (self) |
| `frontend/src/App.tsx` → `frontend/src/app/App.tsx` (replace/relocate) | component | request-response (root shell) | itself (current 3-line placeholder) — being replaced with RESEARCH.md's `LocaleProvider`+`AppRouter`+`AuthProvider` composition | exact (self, full rewrite) |
| `frontend/src/i18n/index.ts` (new) | config | — | none in-repo | no analog — RESEARCH.md "i18next setup" code example |
| `frontend/src/i18n/locales/{en,fa}/{common,settings}.json` (new, 4 files) | config/data | — | none in-repo | no analog — populate from UI-SPEC's Copywriting Contract table |
| `frontend/src/theme/index.ts` (new) | config | — | none in-repo | no analog — RESEARCH.md Pattern 1 (`createAppTheme`) |
| `frontend/src/theme/emotionCache.ts` (new) | config | — | none in-repo | no analog — RESEARCH.md Pattern 1 (`createLtrCache`/`createRtlCache`) |
| `frontend/src/lib/date/dateAdapter.ts` (new: `useCalendarConfig`) | hook | transform | none in-repo | no analog — RESEARCH.md Pattern 3 |
| `frontend/src/lib/date/persianDigits.ts` (new) | utility | transform | none in-repo | no analog — RESEARCH.md "Persian digit conversion" code example |
| `frontend/src/lib/api/client.ts` (new) | service | request-response | none in-repo (backend's `auth_views.py` is the server-side counterpart, not a frontend analog) | no analog — RESEARCH.md Q8/AuthProvider fetch pattern is the closest reference |
| `frontend/src/lib/api/useUserSettings.ts` (new) | hook (service) | CRUD (TanStack Query GET/PATCH) | none in-repo | no analog — new TanStack Query wrapper around `UserSettingsView` |
| `frontend/src/auth/authStore.ts` (new) | store | — | none in-repo | no analog — RESEARCH.md Zustand code example |
| `frontend/src/auth/AuthProvider.tsx` (new) | provider | request-response | none in-repo (server counterpart: `auth_views.CookieTokenRefreshView`) | no analog — RESEARCH.md "React Router v8 setup" code example |
| `frontend/src/auth/ProtectedRoute.tsx` (new) | route (guard) | request-response | none in-repo | no analog — RESEARCH.md code example |
| `frontend/src/features/locale/LocaleProvider.tsx` (new) | provider | — | none in-repo | no analog — RESEARCH.md Pattern 1 full code |
| `frontend/src/features/locale/LanguageToggle.tsx` (new) | component | request-response | none in-repo | no analog — UI-SPEC §1 AppBar spec + RESEARCH.md `setLocale` usage |
| `frontend/src/features/settings/SettingsPage.tsx` (new) | component (page) | CRUD | none in-repo | no analog — UI-SPEC §2 Settings page spec |
| `frontend/src/features/auth-shell/LoginPage.tsx` (new) | component (page) | request-response | none in-repo | no analog — UI-SPEC §3 |
| `frontend/src/features/auth-shell/SignupPage.tsx` (new) | component (page) | request-response | none in-repo | no analog — UI-SPEC §3 |
| `frontend/src/app/AppBar.tsx` (new) | component | — | none in-repo | no analog — UI-SPEC §1 |
| `frontend/src/app/Router.tsx` (new) | route | request-response | none in-repo | no analog — RESEARCH.md "React Router v8 setup" `AppRouter` |
| `frontend/src/test/setup.ts` (new) | config (test) | — | none in-repo | no analog — standard Vitest + jest-dom setup |
| `frontend/src/**/*.test.{ts,tsx}` (new, Wave 0) | test | component/unit | none in-repo (backend `test_isolation.py` is structurally instructive but a different language/framework) | no analog — RESEARCH.md's "Phase Requirements → Test Map" table lists the exact files/commands expected |

## Pattern Assignments

### `backend/apps/users/models.py` (model, CRUD) — add `choices=`

**Analog:** itself — current fields (read in full above)

**Current state** (lines 46-54):
```python
class UserSettings(models.Model):
    user = models.OneToOneField(
        "users.User", on_delete=models.CASCADE, related_name="settings"
    )
    default_currency = models.CharField(max_length=10, default="IRR")
    locale = models.CharField(max_length=10, default="fa")
    calendar_pref = models.CharField(max_length=10, default="jalali")
    telegram_chat_id = models.CharField(max_length=64, blank=True, null=True)
```

**Change to make** (per RESEARCH.md Code Examples, no in-repo precedent for `choices=` exists so this is the canonical source):
```python
LOCALE_CHOICES = [("fa", "Persian"), ("en", "English")]
CALENDAR_CHOICES = [("jalali", "Jalali"), ("gregorian", "Gregorian")]
CURRENCY_CHOICES = [
    ("IRR", "Iranian Rial"),
    ("USD", "US Dollar"),
    ("EUR", "Euro"),
    ("XAU", "Gold (troy ounce equivalent)"),
]

class UserSettings(models.Model):
    ...
    default_currency = models.CharField(max_length=10, default="IRR", choices=CURRENCY_CHOICES)
    locale = models.CharField(max_length=10, default="fa", choices=LOCALE_CHOICES)
    calendar_pref = models.CharField(max_length=10, default="jalali", choices=CALENDAR_CHOICES)
```
A new migration is required (Django tracks `choices=` in field state even though no column type/data changes) — follow the existing `apps/users/migrations/0001_initial.py` numbering convention (next file: `0002_...`).

---

### `backend/apps/users/serializers.py` (serializer, CRUD) — NEW FILE

**Analog:** `backend/apps/core/serializers.py`

**Full existing file** (this IS the pattern to copy — module layout, `ModelSerializer` + `Meta` shape, `read_only_fields` convention):
```python
from rest_framework import serializers

from .models import ExampleOwnedRecord


class ExampleOwnedRecordSerializer(serializers.ModelSerializer):
    class Meta:
        model = ExampleOwnedRecord
        fields = ["id", "label", "owner", "created_at", "updated_at"]
        read_only_fields = ["owner"]
```

**Apply this shape to the new file:**
```python
from rest_framework import serializers

from .models import UserSettings


class UserSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserSettings
        fields = ["locale", "calendar_pref", "default_currency"]
        # No `user`/`id` exposed — this is always "my own settings" (see view below),
        # never addressable by another user's ID. Mirrors ExampleOwnedRecordSerializer's
        # read_only_fields convention of never letting ownership be client-settable —
        # here the equivalent is simply never exposing the FK field at all.
```

---

### `backend/apps/users/views.py` (controller, request-response) — NEW FILE

**Analog:** `backend/apps/users/auth_views.py` (auth/permission conventions) — contrasted against `backend/apps/core/viewsets.py` (why this is NOT an `OwnedModelViewSet`)

**Auth pattern to copy** (from `auth_views.py` lines 63-84, `CookieTokenRefreshView`/`LogoutView` — both use DRF generic/APIView classes with explicit `permission_classes`, no override of `authentication_classes` since the global JWT-only default applies):
```python
class LogoutView(APIView):
    """... Requires a valid JWT access token, consistent with every other
    `/api/*` endpoint's bearer-only auth."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        ...
```
Note: `IssueJWTFromSessionView` (lines 30-60) is the ONE deliberate exception that overrides `authentication_classes = [SessionAuthentication]` — the new `UserSettingsView` must NOT follow that override; it should rely purely on the global `REST_FRAMEWORK["DEFAULT_AUTHENTICATION_CLASSES"]` (JWT-only, `config/settings/base.py` line 181-183), matching `CookieTokenRefreshView`/`LogoutView`'s plain `permission_classes = [IsAuthenticated]` with no `authentication_classes` override.

**Why NOT `OwnedModelViewSet`** (contrast from `backend/apps/core/viewsets.py` lines 8-20):
```python
class OwnedModelViewSet(viewsets.ModelViewSet):
    """Base for every viewset over an OwnedModel. Subclasses set only
    queryset/serializer_class — scoping and ownership assignment are automatic..."""
    permission_classes = [permissions.IsAuthenticated, IsOwner]

    def get_queryset(self):
        return super().get_queryset().for_user(self.request.user)

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user)
```
`UserSettings` is a `OneToOneField(user)`, not an `OwnedModel` (no `owner` FK, no `for_user()` queryset manager) — a `ModelViewSet` would wrongly expose list/create/delete actions on a resource that can never be listed or created (one row per user, created alongside `User` in the Phase 1 migration). Use `generics.RetrieveUpdateAPIView` instead, exactly as RESEARCH.md's Code Examples section specifies:
```python
from rest_framework import generics, permissions

from .models import UserSettings
from .serializers import UserSettingsSerializer


class UserSettingsView(generics.RetrieveUpdateAPIView):
    """GET/PATCH /api/users/me/settings/ — always operates on request.user's own
    UserSettings row, never addressable by ID."""

    serializer_class = UserSettingsSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_object(self):
        return self.request.user.settings
```

---

### `backend/api/urls.py` (route, request-response) — MODIFY (not `apps/users/urls.py`)

**Analog:** `backend/apps/users/urls.py` (path-based registration, not router.register)

**Current full file** (`backend/apps/users/urls.py`):
```python
from django.urls import path

from .auth_views import CookieTokenRefreshView, IssueJWTFromSessionView, LogoutView

urlpatterns = [
    path("token/", IssueJWTFromSessionView.as_view(), name="auth-token"),
    path("token/refresh/", CookieTokenRefreshView.as_view(), name="auth-token-refresh"),
    path("logout/", LogoutView.as_view(), name="auth-logout"),
]
```

**Current `backend/api/urls.py`** (router-based — the settings view does NOT get registered here via `router.register`, since it's not a viewset; add a plain `path()` alongside the router's `urlpatterns`):
```python
from rest_framework.routers import DefaultRouter

from apps.core.viewsets import ExampleOwnedRecordViewSet

router = DefaultRouter()
router.register(
    "_internal/example-owned-records",
    ExampleOwnedRecordViewSet,
    basename="example-owned-record",
)

urlpatterns = router.urls
```

**Change to make** — add the settings path to `urlpatterns` explicitly (a `DefaultRouter` only auto-generates URLs for registered viewsets; a plain `APIView`/`generics` view needs a manual `path()` entry, following `apps/users/urls.py`'s `path(name, View.as_view(), name=...)` convention):
```python
from django.urls import path
from rest_framework.routers import DefaultRouter

from apps.core.viewsets import ExampleOwnedRecordViewSet
from apps.users.views import UserSettingsView

router = DefaultRouter()
router.register(
    "_internal/example-owned-records",
    ExampleOwnedRecordViewSet,
    basename="example-owned-record",
)

urlpatterns = router.urls + [
    path("users/me/settings/", UserSettingsView.as_view(), name="user-settings"),
]
```
This resolves to `/api/users/me/settings/` because `config/urls.py` line 38 mounts `api.urls` at `path("api/", include("api.urls"))`.

---

### `backend/apps/core/dates.py` + `backend/apps/core/serializer_fields.py` (utility, transform) — NEW FILES

**No in-repo analog** — RESEARCH.md's Pattern 2 code block is the canonical source (verified structure, not illustrative). Copy verbatim (see RESEARCH.md lines 285-338), but the exact leap-year Gregorian dates used in the accompanying test MUST be live-confirmed via `jdatetime.date(1403, 12, 30).togregorian().isoformat()` inside the backend container during implementation (RESEARCH.md Assumptions Log A1 — flagged as illustrative, not verified).

Key structural rule carried from PITFALLS.md (also stated in RESEARCH.md): DB columns are always Gregorian `DateField`; `jdatetime` objects/strings exist only inside this module's conversion boundary. `JalaliDateField.to_internal_value` must catch `(ValueError, TypeError)` and re-raise as `serializers.ValidationError` — never let a raw `ValueError` reach DRF's default exception handler as an unhandled 500 (mirrors the general DRF error-handling posture already implicit in this codebase's other serializers, which rely on DRF's built-in field validation rather than hand-rolled 500-prone paths).

---

### `backend/apps/core/tests/test_dates.py` (test, unit) — NEW FILE

**Analog:** `backend/apps/core/tests/test_isolation.py` (structure/docstring convention)

**Structural pattern to copy** (module docstring explaining what/why, direct import of the module under test, `apps.X` absolute import style):
```python
"""Cross-user data-isolation integration tests for AUTH-05, targeting the
ExampleOwnedRecord fixture ... This file is the canonical TEMPLATE per
RESEARCH.md Pattern 3: every later phase's own OwnedModel subclass ...
MUST add an equivalent isolation test suite following this exact shape
... copy this structure, don't invent a new one."""
import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from apps.core.models import ExampleOwnedRecord
```
Apply the same "explain what/why + point at RESEARCH.md pattern" docstring convention, same `apps.core.X` import style, but this file's tests are pure-function unit tests (no `@pytest.mark.django_db`, no `APIClient`) since `apps/core/dates.py` has no DB dependency — use `@pytest.mark.parametrize` exactly as RESEARCH.md's own test code example shows (lines 340-389), which is consistent with this project's pytest-based test framework (`pytest-django`, configured in `backend/pyproject.toml`).

---

### `backend/apps/users/tests/test_settings.py` (test, integration) — NEW FILE

**Analog:** `backend/apps/core/tests/test_isolation.py` (class grouping + URL constants) combined with `backend/conftest.py` (fixtures) and `backend/apps/users/tests/test_login_logout.py` (function-based alternative already used in this same app)

**Fixtures available for reuse** (`backend/conftest.py`, full file read above):
```python
@pytest.fixture
def api_client():
    return APIClient()

@pytest.fixture
def alice(django_user_model):
    return django_user_model.objects.create_user(
        email="alice@example.com", password="alice-pw-1", is_active=True
    )

@pytest.fixture
def bob(django_user_model):
    return django_user_model.objects.create_user(
        email="bob@example.com", password="bob-pw-1", is_active=True
    )
```
These `alice`/`bob` users will each have a `UserSettings` row auto-created (per the Phase 1 migration note in `apps/users/models.py`'s docstring: "UserSettings is created in this same migration ... referential simplicity"). Confirm this at implementation time — if `UserSettings` rows are NOT auto-created via a signal, use `UserSettingsFactory` from `apps/users/tests/factories.py` instead (already supports arbitrary kwargs: `UserSettingsFactory(user=alice, locale="en")`).

**URL constant + class-grouping pattern to copy** (from `test_isolation.py` lines 26-34):
```python
LIST_URL = "/api/_internal/example-owned-records/"

def detail_url(pk):
    return f"/api/_internal/example-owned-records/{pk}/"

@pytest.mark.django_db
class TestExampleOwnedRecordIsolation:
    def setup_method(self):
        ...
```
Apply as:
```python
SETTINGS_URL = "/api/users/me/settings/"

@pytest.mark.django_db
class TestUserSettingsView:
    def test_get_returns_own_settings(self, api_client, alice):
        api_client.force_authenticate(alice)
        resp = api_client.get(SETTINGS_URL)
        assert resp.status_code == 200

    def test_patch_locale_persists(self, api_client, alice):
        api_client.force_authenticate(alice)
        resp = api_client.patch(SETTINGS_URL, {"locale": "en"}, format="json")
        assert resp.status_code == 200
        alice.settings.refresh_from_db()
        assert alice.settings.locale == "en"

    def test_invalid_locale_rejected(self, api_client, alice):
        api_client.force_authenticate(alice)
        resp = api_client.patch(SETTINGS_URL, {"locale": "xx"}, format="json")
        assert resp.status_code == 400

    def test_requires_authentication(self, api_client):
        resp = api_client.get(SETTINGS_URL)
        assert resp.status_code == 401
```
`force_authenticate()` is `test_isolation.py`'s own stated technique for testing permission/queryset scoping independent of the real JWT flow (lines 12-16 docstring) — use it here for the same reason (settings-scoping logic is orthogonal to JWT auth, which is already covered by `test_login_logout.py`). Cover both `choices=` rejection (per RESEARCH.md's Phase Requirements → Test Map, LOCALE-04 row) and the 401-unauthenticated case (ASVS V4/V2 rows in RESEARCH.md's Security Domain section).

---

### Frontend: `src/theme/emotionCache.ts` + `src/theme/index.ts` + `src/features/locale/LocaleProvider.tsx` (provider/config) — NEW, no in-repo analog

**Source:** RESEARCH.md Pattern 1 (lines 196-276) — copy verbatim as the starting point, this is HIGH-confidence code verified against official MUI RTL docs on 2026-07-12. One package-name correction already baked into RESEARCH.md that UI-SPEC's literal text does NOT yet reflect: use `@mui/stylis-plugin-rtl` (not the community `stylis-plugin-rtl` UI-SPEC's Design System table names) — RESEARCH.md flags this explicitly as a correction to UI-SPEC. Similarly, RESEARCH.md corrects UI-SPEC's `fontFamily` string: use `'"Vazirmatn Variable", "Roboto", "Segoe UI", Arial, sans-serif'`, not `'"Vazirmatn", ...'`.

```tsx
// src/theme/emotionCache.ts
import createCache from '@emotion/cache';
import { prefixer } from 'stylis';
import rtlPlugin from '@mui/stylis-plugin-rtl';

export const createLtrCache = () =>
  createCache({ key: 'mui', stylisPlugins: [prefixer] });

export const createRtlCache = () =>
  createCache({ key: 'muirtl', stylisPlugins: [prefixer, rtlPlugin] });
```
Full `LocaleProvider` (single `useEffect` co-locating i18next + `<html dir/lang>` + theme direction — the one-effect discipline is the entire point, per RESEARCH.md's Pitfall A) is in RESEARCH.md lines 222-274.

---

### Frontend: `src/lib/date/dateAdapter.ts` (hook, transform) — NEW, no in-repo analog

**Source:** RESEARCH.md Pattern 3 (lines 400-426) — the `useCalendarConfig(calendarPref)` hook. Critical wiring detail: import calendar/locale objects from their exact subpaths (`react-date-object/calendars/persian`, `react-date-object/locales/persian_fa`, `.../calendars/gregorian`, `.../locales/gregorian_en`) — RESEARCH.md's Pitfall C names this exact failure mode (silent missing-locale runtime errors) if imports are inlined per-component instead of centralized in this one shared module.

---

### Frontend: `src/auth/authStore.ts` + `AuthProvider.tsx` + `ProtectedRoute.tsx` (store/provider/guard) — NEW, no in-repo analog

**Source:** RESEARCH.md "React Router v8 setup with JWT-aware protected route" (lines 622-697) — copy verbatim. Server-side counterpart already exists and must not be duplicated/reinvented: `backend/apps/users/auth_views.CookieTokenRefreshView` (reads `settings.AUTH_COOKIE_REFRESH` cookie, already implements the httpOnly-refresh-cookie half this frontend code calls via `fetch('/api/auth/token/refresh/', { credentials: 'include' })`). The three-state (`checking`/`authenticated`/`unauthenticated`) pattern in `authStore.ts` directly answers RESEARCH.md's Pitfall B (false "logged out" flash on reload) — do not collapse this to a two-state boolean.

---

## Shared Patterns

### Backend: JWT-bearer-only auth (no `authentication_classes` override)
**Source:** `backend/config/settings/base.py` lines 178-185 (`REST_FRAMEWORK["DEFAULT_AUTHENTICATION_CLASSES"]`) + `backend/apps/users/auth_views.py`'s `CookieTokenRefreshView`/`LogoutView` (plain `permission_classes = [IsAuthenticated]`, no auth override)
**Apply to:** `UserSettingsView` — do not add `authentication_classes`; the global JWT default already applies, exactly like every `/api/*` endpoint except the one deliberate `IssueJWTFromSessionView` exception.
```python
REST_FRAMEWORK = {
    ...
    "DEFAULT_AUTHENTICATION_CLASSES": (
        "rest_framework_simplejwt.authentication.JWTAuthentication",
    ),
    "DEFAULT_PERMISSION_CLASSES": ("rest_framework.permissions.IsAuthenticated",),
}
```

### Backend: "resolve to request.user, never accept an ID param" access-control pattern
**Source:** `backend/apps/core/viewsets.py`'s `OwnedModelViewSet.get_queryset()` (`.for_user(self.request.user)`) — same access-control *philosophy* applied differently for a 1:1 resource
**Apply to:** `UserSettingsView.get_object()` returning `self.request.user.settings` directly — structurally stronger than the `OwnedModel` pattern since there is no ID param in the URL at all (no IDOR surface by construction, per RESEARCH.md's Security Domain table).

### Backend: pytest test file conventions (module docstring explaining intent + RESEARCH.md pattern references, `apps.X` absolute imports, `@pytest.mark.django_db` on integration tests only)
**Source:** `backend/apps/core/tests/test_isolation.py` (full file, canonical per its own docstring: "copy this structure, don't invent a new one")
**Apply to:** `test_dates.py` (unit, no `django_db` needed), `test_settings.py` (integration, `django_db` + `conftest.py` fixtures)

### Frontend: RTL/theme/i18n "single source of truth, one effect" discipline
**Source:** RESEARCH.md Pattern 1 + Pitfall A — no in-repo precedent (frontend is greenfield this phase), but this is the single most load-bearing architectural rule for every frontend file this phase creates
**Apply to:** `LocaleProvider.tsx` and any component that touches direction/language — never set `document.documentElement.dir`, `i18n.changeLanguage()`, or theme `direction` independently of one another.

### Frontend: CSS logical properties only, never physical (`marginInlineStart` not `marginLeft`)
**Source:** UI-SPEC RTL/LTR Mirroring Rules table (row: "Spacing/alignment (all components)")
**Apply to:** every custom `sx` prop / styled component across `AppBar.tsx`, `SettingsPage.tsx`, `LoginPage.tsx`, `SignupPage.tsx` — MUI's `sx` shorthand (`ml`, `pr`, etc.) already maps to logical properties when `theme.direction` is set; never hand-write `margin-left`/`text-align: left`.

### Frontend: Persian-digit display is render-only, never stored/transmitted
**Source:** UI-SPEC "Numeral & Locale Display Rules" (D-04) + RESEARCH.md `toPersianDigits()`/`toEnglishDigits()` code example
**Apply to:** any component rendering a number/date in `fa` locale calls `toPersianDigits()` at the final render step only; any input reading a number/date calls `toEnglishDigits()` on change/submit before validation — applies now to `SettingsPage.tsx`'s currency labels and will apply to every later phase's amount fields.

## No Analog Found

Files with no close in-repo match — planner must use RESEARCH.md's Code Examples / UI-SPEC's Screen & Component Inventory directly rather than an existing-code analog:

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| `backend/apps/core/dates.py`, `serializer_fields.py` | utility | transform | No Jalali/date-conversion utility exists yet in this codebase — first of its kind, per ARCHITECTURE.md's explicit mandate that this phase establishes it |
| All 22 new frontend files under `src/i18n/`, `src/theme/`, `src/lib/`, `src/auth/`, `src/features/`, `src/app/` | component/hook/provider/store/config | mixed | Frontend has only a 2-file placeholder scaffold (`App.tsx`/`main.tsx`) and zero of MUI/i18n/routing/date-picker/test-runner installed — RESEARCH.md's Code Examples section (Patterns 1-3, i18next setup, React Router setup) is HIGH-confidence, doc-verified reference code written specifically to seed this gap |
| `frontend/src/**/*.test.{ts,tsx}` | test | component/unit | No frontend test exists anywhere in the repo yet (Vitest not installed) — RESEARCH.md's "Phase Requirements → Test Map" table names the exact expected test files/assertions to write from scratch |

## Metadata

**Analog search scope:** `backend/apps/core/`, `backend/apps/users/`, `backend/api/`, `backend/config/settings/`, `backend/conftest.py`, `frontend/src/`, `frontend/package.json`, `frontend/vite.config.ts`, `frontend/tsconfig.json`
**Files scanned:** 21 (all directly read in full; confirmed via `grep`/`find` that no `choices=` precedent and no additional users/core app files exist beyond those read)
**Pattern extraction date:** 2026-07-11
