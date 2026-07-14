# Phase 5: Notification Dispatcher Skeleton - Pattern Map

**Mapped:** 2026-07-15
**Files analyzed:** 24 new/modified files
**Analogs found:** 17 / 24 (7 route to 05-RESEARCH.md patterns — no repo analog exists)

## File Classification

### Backend — new app `backend/apps/notifications/`

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `apps/notifications/__init__.py` | config | — | `apps/accounting/__init__.py` (empty) | exact |
| `apps/notifications/apps.py` | config | — | `apps/users/apps.py` (ready() imports signals) | exact |
| `apps/notifications/models.py` — `NotificationEvent`, `Notification`, `NotificationDeliveryLog`, `TelegramLinkCode` | model | CRUD (owner-scoped) | `apps/accounting/models.py` (`Account`/`Transaction` on `OwnedModel`) | exact |
| `apps/notifications/models.py` — `NotificationPreference` | model | CRUD (1:1 singleton) | `apps/users/models.py` (`UserSettings`) | exact |
| `apps/notifications/models.py` — `TelegramBotState` | model | singleton state | **no analog** — plain `models.Model` singleton, RESEARCH Pattern 3 | none |
| `apps/notifications/signals.py` — preference auto-create | signal | event-driven | `apps/users/signals.py` | exact |
| `apps/notifications/signals.py` — event→dispatch queue | signal | event-driven | **no analog** — RESEARCH Code Example "Signal → on_commit → dispatch" | none |
| `apps/notifications/messages.py` | utility | transform | **no analog** — RESEARCH A5 (Python-side en/fa registry; copy verbatim from 05-UI-SPEC.md Copywriting Contract `[backend]` rows) | none |
| `apps/notifications/channels.py` | service | fan-out adapters | **no analog** — RESEARCH Pattern 1 (Protocol + InApp/Email/Telegram) | none |
| `apps/notifications/telegram.py` | service | external HTTP | **no analog** — RESEARCH Pattern 2 code example (sync httpx client) | none |
| `apps/notifications/tasks.py` | task (Celery) | event-driven + batch poll | **no analog** — repo has ZERO real Celery tasks (verified: no `tasks.py`, no `@shared_task` anywhere; only `config/celery.py` infrastructure). Use RESEARCH Code Examples "Idempotent dispatch task" + "Poll task skeleton" | none |
| `apps/notifications/serializers.py` | serializer | CRUD | `apps/users/serializers.py` (`UserSettingsSerializer`) + `apps/accounting/serializers.py` | exact |
| `apps/notifications/views.py` / `viewsets.py` | controller | request-response | `apps/core/viewsets.py` + `apps/accounting/viewsets.py` (`@action` precedent) + `apps/users/views.py` (1:1 view) | exact |
| `apps/notifications/admin.py` | config | — | `apps/accounting/admin.py` (`OwnedModelAdmin` + `admin_site`) | exact |
| `apps/notifications/tests/` | test | — | `apps/accounting/tests/test_account_isolation.py`, `apps/users/tests/test_settings.py`, `backend/conftest.py` fixtures | exact |

### Backend — modified files

| Modified File | Role | Data Flow | Analog / Pattern | Match Quality |
|---------------|------|-----------|------------------|---------------|
| `config/settings/base.py` | config | — | itself — existing `env()`, `CELERY_*`, `INSTALLED_APPS` blocks (excerpts below) | exact |
| `api/urls.py` | route | — | itself — router.register + path() list | exact |
| `requirements/base.txt` | config | — | itself — pinned `name==version` lines; `httpx` currently unpinned in dev.txt only | exact |
| `docker-compose.yml` (celery-worker `-Q`) | config | — | itself — RESEARCH Pitfall 3 fix (load-bearing) | exact |
| `.env.example` | config | — | itself — commented-var documentation style | exact |

### Frontend

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `src/lib/api/useNotifications.ts` | hook | request-response (polled) | `src/lib/api/useAccounts.ts` (paginated list + mutation + invalidate) — `refetchInterval` is repo-first, RESEARCH code example | role-match |
| `src/lib/api/useNotificationPreferences.ts` | hook | request-response | `src/lib/api/useUserSettings.ts` | exact |
| `src/features/notifications/NotificationBell.tsx` | component | request-response | `src/app/AppBar.tsx` (IconButton + anchored Menu state pattern) | role-match |
| `src/features/notifications/NotificationBell.test.tsx` | test | — | `src/app/AppBar.test.tsx` + `src/lib/api/useAccounts.test.ts` | exact |
| `src/app/AppBar.tsx` (bell insertion) | component | — | itself — insert inside `status === "authenticated"` fragment before hamburger | exact |
| `src/features/settings/SettingsPage.tsx` (Notifications section) | component | form | itself — RHF `Controller` + `Paper` section + dirty-gated Save + Snackbar | exact |
| `src/i18n/locales/{en,fa}/notifications.json` + `src/i18n/index.ts` | config | — | existing namespace registration in `src/i18n/index.ts` | exact |
| Relative-time / absolute-date fallback | utility | transform | `src/lib/date/apiDate.ts` (`apiToDateObject`) for the ≥7-day fallback; buckets themselves are new i18n strings | partial |

## Pattern Assignments

### `apps/notifications/models.py` — owner-scoped models (model, CRUD)

**Analog:** `backend/apps/core/models.py` + `backend/apps/accounting/models.py`

**OwnedModel base** (`apps/core/models.py` lines 24-56): every owned model inherits `OwnedModel`, getting `owner` FK (`related_name="+"`, db_index), `created_at`/`updated_at`, and `objects = OwnedManager()` with `.for_user()`. `NotificationEvent`, `Notification`, `NotificationDeliveryLog`'s parent event, and `TelegramLinkCode` are all owner-scoped.

**Concrete model shape to copy** (`apps/accounting/models.py` lines 18-40, `Account`):
```python
from apps.core.models import OwnedModel

class Account(OwnedModel):
    """docstring citing the phase decision IDs..."""
    name = models.CharField(max_length=100)
    ...
    class Meta:
        ordering = ["name"]  # closes Phase 1's deferred UnorderedObjectListWarning item

    def __str__(self):
        return self.name
```
- `Notification` needs `Meta.ordering = ["-created_at"]` (RESEARCH Pattern 4 — OwnedModel has no default ordering; pagination warns without it).
- Choices convention: module-level `X_CHOICES` list-of-tuples (`apps/accounting/models.py` lines 6-15) — use for `event_type`, `channel`, delivery `status`.
- Composite-index convention when needed (`Transaction.Meta.indexes`, lines 121-124): `models.Index(fields=["owner", ...])` — apply to `Notification` (`["owner", "read_at"]` serves the unread-count query) if desired.
- Conditional `UniqueConstraint` convention (`Transaction.Meta.constraints`, lines 125-135 use `CheckConstraint` with `condition=`) — the `dedupe_key` constraint follows the same `Meta.constraints` shape: `UniqueConstraint(fields=["owner", "dedupe_key"], condition=Q(dedupe_key__isnull=False), name=...)` per RESEARCH Open Question 3.
- House style: heavy explanatory docstrings/comments citing decision IDs (D-xx) and pitfalls on every model.

### `apps/notifications/models.py` — `NotificationPreference` (model, 1:1 singleton)

**Analog:** `backend/apps/users/models.py` lines 62-73 (`UserSettings`) — mirror EXACTLY, not `OwnedModel`:
```python
class UserSettings(models.Model):
    user = models.OneToOneField(
        "users.User", on_delete=models.CASCADE, related_name="settings"
    )
    default_currency = models.CharField(
        max_length=10, default="IRR", choices=CURRENCY_CHOICES
    )
    ...
```
For `NotificationPreference`: `related_name="notification_preference"`, three `BooleanField(default=True)` toggles, `lead_time_days = PositiveSmallIntegerField(default=3, validators=[MaxValueValidator(30)])` (RESEARCH Pattern 5). **`telegram_chat_id` already exists on `UserSettings` (line 73, `max_length=64, blank=True, null=True`) — do NOT move it; the linking flow populates it.**

### `apps/notifications/signals.py` (signal, event-driven)

**Analog:** `backend/apps/users/signals.py` lines 1-18 (complete file) — the preference auto-create signal is a verbatim adaptation:
```python
from django.db.models.signals import post_save
from django.dispatch import receiver

from .models import User, UserSettings

@receiver(post_save, sender=User)
def create_user_settings(sender, instance, created, **kwargs):
    if created:
        UserSettings.objects.get_or_create(user=instance)
```
The `NotificationEvent → dispatch` signal has no repo analog — copy RESEARCH.md "Signal → on_commit → dispatch" code example verbatim (`transaction.on_commit(lambda: dispatch_notification.delay(instance.pk))` — Pitfall 1).

**Registration** (`apps/users/apps.py` lines 1-9 — copy for `apps/notifications/apps.py`):
```python
from django.apps import AppConfig

class UsersConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.users"

    def ready(self):
        from . import signals  # noqa: F401
```

### `apps/notifications/views.py` — `NotificationPreferenceView` (controller, request-response)

**Analog:** `backend/apps/users/views.py` lines 1-19 (complete file) — the no-ID-in-URL 1:1 pattern:
```python
from rest_framework import generics, permissions

class UserSettingsView(generics.RetrieveUpdateAPIView):
    """GET/PATCH /api/users/me/settings/ -- always operates on request.user's own
    UserSettings row, never addressable by ID..."""
    serializer_class = UserSettingsSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_object(self):
        return self.request.user.settings
```
For preferences: `get_object()` returns `self.request.user.notification_preference` (no get_or_create fallback — the signal guarantees the row; a missing row is a data-integrity bug, per the users/signals.py docstring).

### `apps/notifications/viewsets.py` — `NotificationViewSet` (controller, request-response)

**Analog:** `backend/apps/core/viewsets.py` lines 22-34 + `backend/apps/accounting/viewsets.py`.

**Zero-override base** (`apps/core/viewsets.py`):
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
Minimal subclass shape (`apps/accounting/viewsets.py` lines 83-85):
```python
class IncomeSourceViewSet(ProtectedErrorDestroyMixin, OwnedModelViewSet):
    queryset = IncomeSource.objects.all()
    serializer_class = IncomeSourceSerializer
```
**Extra-action precedent** (`apps/accounting/viewsets.py` line 124-126, `TransactionViewSet.summary`):
```python
    @action(detail=False, methods=["get"])
    def summary(self, request):
        ...
        return Response({...})
```
Copy for `unread-count` (`@action(detail=False, methods=["get"], url_path="unread-count")` → `{"count": qs.filter(read_at__isnull=True).count()}`) and `mark-read` (`@action(detail=True, methods=["post"], url_path="mark-read")`). Consider restricting the viewset to read-only + actions (`mixins.ListModelMixin + RetrieveModelMixin + GenericViewSet` with the same two overrides) — clients never POST/DELETE notifications directly; only channels create rows.

**Non-model endpoint precedent** (`apps/accounting/viewsets.py` lines 169-193, `TransferViewSet`): plain `viewsets.ViewSet`/`APIView` with `permission_classes = [permissions.IsAuthenticated]`, delegating logic to functions, never querying models it doesn't own — copy this shape for the telegram `link-code` / `status` / `unlink` and `test-notification` endpoints (each only creates rows / reads `request.user` state and returns; NEVER calls channel code inline — RESEARCH anti-pattern).

### `apps/notifications/serializers.py` (serializer, CRUD)

**Analog:** `backend/apps/users/serializers.py` lines 6-11 (preference serializer — field allowlist, no `user`/`id`):
```python
class UserSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserSettings
        fields = ["locale", "calendar_pref", "default_currency"]
        # No `user`/`id` field exposed -- this is always "my own settings"...
```
`NotificationPreferenceSerializer`: `fields = ["in_app_enabled", "email_enabled", "telegram_enabled", "lead_time_days"]`. **Never expose `telegram_chat_id` as writable anywhere** (RESEARCH Pattern 5 note — proof-of-chat-control security invariant).

Owned-list serializer shape (`apps/accounting/serializers.py` lines 62-66, `IncomeSourceSerializer`):
```python
class IncomeSourceSerializer(serializers.ModelSerializer):
    class Meta:
        model = IncomeSource
        fields = ["id", "name", "is_archived", "owner", "created_at", "updated_at"]
        read_only_fields = ["owner", "created_at", "updated_at"]
```
`NotificationSerializer`: `["id", "title", "body", "link", "read_at", "created_at"]`, everything read-only (mutation only via the mark-read action).

### `apps/notifications/admin.py` (config)

**Analog:** `backend/apps/accounting/admin.py` lines 1-33 — register against `admin_site` (the superuser-gated `SuperuserAdminSite` from `apps/core/admin.py` line 18), never `django.contrib.admin.site`:
```python
from apps.core.admin import OwnedModelAdmin, admin_site
from .models import Account, ...

class AccountAdmin(OwnedModelAdmin):
    list_display = ("name", "currency", "opening_balance", "is_archived")
    list_filter = ("currency", "is_archived")

admin_site.register(Account, AccountAdmin)
```
Every OwnedModel admin MUST inherit `OwnedModelAdmin` (mandated by its docstring, `apps/core/admin.py` lines 21-30). `NotificationDeliveryLog.event` is an owner-scoped FK → declare `owner_scoped_fk_fields = ("event",)` (precedent: `TransactionAdmin` line 27). `NotificationPreference`/`TelegramBotState` are not OwnedModels — plain `admin.ModelAdmin` registered on `admin_site` is fine (no OwnedModel precedent needed; `UserSettings` itself is registered in `apps/users/admin.py` — check and mirror its registration style if registering).

### `apps/notifications/tasks.py` (task, event-driven + batch) — NO ANALOG

The repo has **zero real Celery tasks** (verified: no `tasks.py` files, no `@shared_task` anywhere; `config/__init__.py` imports the celery app so `shared_task` works project-wide, and `config/celery.py` runs `app.autodiscover_tasks()` — so a `tasks.py` module inside an INSTALLED_APPS app is discovered automatically, nothing to wire).

Use the RESEARCH.md Code Examples verbatim as the pattern source:
- "Idempotent dispatch task" (`bind=True, max_retries=3, retry_backoff=True`; per-channel DeliveryLog idempotency check before send; `self.retry()` only on transient failures — Pitfall 2)
- "Poll task skeleton with lock + offset" (`cache.add` lock via the existing Valkey `CACHES["default"]`, offset persisted AFTER processing, `finally: cache.delete(LOCK_KEY)` — Pitfalls 4/6)
- "Atomic single-use code claim" (single `queryset.update()` returning rows-affected)

One repo convention DOES apply (from `apps/core/models.py` OwnedModel docstring, lines 35-41): *"any Celery task that touches owned data must... re-derive/re-validate ownership inside the task body... never trust a bare object_id alone."* `dispatch_notification(event_id)` satisfies the spirit — the event_id originates server-side from the signal (never client input), and the task derives the owner from the event row itself; document this in the task docstring the way the repo documents every convention decision.

### `apps/notifications/telegram.py`, `channels.py`, `messages.py` — NO ANALOG

Route to RESEARCH.md: Pattern 2 code example (`TelegramClient` over `httpx.Client(base_url=..., timeout=10)`), Pattern 1 (`NotificationChannel` Protocol + three adapters returning a `DeliveryResult`), A5 (en/fa dict registry rendering `RenderedMessage(title, body, link)`). Constraints to carry over from repo house style: token never logged (Pitfall 5 — `TELEGRAM_BOT_TOKEN` interpolation confined to `telegram.py`), heavy decision-citing docstrings, and message copy taken **verbatim** from 05-UI-SPEC.md's Copywriting Contract `[backend]` rows. EmailChannel wraps `django.core.mail.send_mail` — zero new infrastructure (EMAIL_* block below).

### `config/settings/base.py` (config, modified)

**Analog:** itself. Three insertion points:

**INSTALLED_APPS** (lines 21-43 — append after `"apps.accounting"`):
```python
    "apps.core",
    "apps.users",
    "apps.accounting",
```
→ add `"apps.notifications"`. **The app name is load-bearing:** `CELERY_TASK_ROUTES` (lines 208-214) already routes it:
```python
CELERY_TASK_ROUTES = {
    "apps.notifications.tasks.*": {"queue": "notifications"},
    "apps.assets.tasks.*": {"queue": "pricing"},
}
```

**Env-var convention** (line 9 / lines 220-227 pattern — `env("NAME", default=...)` with an explanatory comment block):
```python
TELEGRAM_BOT_TOKEN = env("TELEGRAM_BOT_TOKEN", default="")
TELEGRAM_BOT_USERNAME = env("TELEGRAM_BOT_USERNAME", default="")
```

**CELERY_BEAT_SCHEDULE** — new dict next to the existing CELERY block (lines 206-214), per RESEARCH code example (`"poll-telegram-updates"` @ 30.0s; synced into the already-running `DatabaseScheduler`'s DB rows on beat startup — Pitfall 8: name the entry stably).

**Email is already fully wired** (lines 220-227): `EMAIL_BACKEND` smtp, `EMAIL_HOST` default `"mailpit"`, `DEFAULT_FROM_EMAIL` default `"noreply@expenditure.local"` — EmailChannel consumes as-is.

### `api/urls.py` (route, modified)

**Analog:** itself (lines 1-31). Router registration + explicit path list:
```python
router.register("transactions", TransactionViewSet, basename="transaction")
...
urlpatterns = router.urls + [
    path("users/me/settings/", UserSettingsView.as_view(), name="user-settings"),
]
```
Add `router.register("notifications", NotificationViewSet, basename="notification")` (actions give `/api/notifications/unread-count/` and `/api/notifications/{id}/mark-read/` for free) plus `path()` entries for `notifications/preferences/`, `notifications/telegram/` (status), `notifications/telegram/link-code/`, `notifications/telegram/unlink/`, `notifications/test/`. **Caution:** register `path()` sub-routes carefully vs the router's `/notifications/{pk}/` detail route — DRF routers match `{pk}` greedily; either use `@action` names on the viewset for everything under `/notifications/`, or place the literal paths BEFORE `router.urls` in `urlpatterns`.

### `docker-compose.yml` (config, modified) — LOAD-BEARING

Lines 88-96 (current worker consumes only the default queue — Pitfall 3, silent total failure):
```yaml
  celery-worker:
    build: { context: ./backend }
    command: ["celery", "-A", "config", "worker", "-l", "info"]
    env_file: .env
```
→ `command: ["celery", "-A", "config", "worker", "-l", "info", "-Q", "celery,notifications"]`. The dev override (`docker-compose.override.yml` lines 22-26) only adds volumes, no command override — it inherits the fix automatically. `env_file: .env` already flows `TELEGRAM_*` vars to backend/worker/beat; no compose env plumbing changes.

### `requirements/base.txt` (config, modified)

Pinned `name==version` lines (e.g. `celery==5.6.3`, `redis==5.2.1`). Add `httpx==0.28.1`; remove the unpinned `httpx` line from `requirements/dev.txt` (currently dev-only). Rebuild backend/celery images after.

### `.env.example` (config, modified)

Follows a commented-documentation style with section headers (`# --- SeaweedFS S3 client config ---`) and commented-out optional vars. Add a `# --- Telegram bot (Phase 5 notifications) ---` section documenting `TELEGRAM_BOT_TOKEN` / `TELEGRAM_BOT_USERNAME` names without real values, noting graceful degradation when unset and the `HTTPS_PROXY` escape hatch (RESEARCH Pitfall 7).

### `apps/notifications/tests/` (test)

**Analog 1 — isolation suite:** `backend/apps/accounting/tests/test_account_isolation.py` lines 1-75 (complete canonical template). Structure: module docstring citing the template mandate, `LIST_URL` constant + `detail_url()`, `@pytest.mark.django_db` class with `setup_method` creating alice/bob + one row each, then the five canonical tests:
```python
    def test_cannot_retrieve_other_users_object_by_guessed_id(self):
        client = APIClient()
        client.force_authenticate(self.alice)
        resp = client.get(detail_url(self.bob_account.id))
        assert resp.status_code == 404  # 404, not 403 -- don't confirm the row exists at all
    ...
    def test_owned_queryset_for_user_excludes_other_users_rows(self):
        visible_to_alice = Account.objects.for_user(self.alice)
        assert list(...) == [self.alice_account.id]
```
Apply to `Notification` and `NotificationEvent` (and the unread-count/mark-read actions: bob's rows never affect alice's count; alice cannot mark-read bob's row → 404).

**Analog 2 — 1:1 settings API suite:** `backend/apps/users/tests/test_settings.py` lines 1-62. Uses `api_client`/`alice` conftest fixtures, `force_authenticate`, PATCH-persist-refresh_from_db assertions, invalid-choice → 400, unauthenticated → 401, and the signal test (`test_new_user_has_settings_row_via_signal`, lines 52-61) — mirror all of these for `NotificationPreference` including lead_time_days range validation (31 → 400).

**Shared fixtures:** `backend/conftest.py` provides `api_client`, `alice`, `bob` (lines 37-53). **Two autouse fixtures the test plans MUST account for:**
1. `_use_real_email_backend` (lines 5-17) forces the REAL SMTP backend in every test — `django.core.mail.outbox` locmem assertions will NOT work by default. Email-channel unit tests must re-override `settings.EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"` locally (via the `settings` fixture) OR assert against real Mailpit like the auth tests do. RESEARCH's "locmem assertion" line assumed the Django default; this conftest deliberately reverses it.
2. `_clear_cache` (lines 20-34) clears the Valkey cache before every test — the `cache.add` poll lock and the test-endpoint rate limit are automatically isolated per test; no extra teardown needed.

**on_commit testing:** pytest-django's `django_capture_on_commit_callbacks` fixture (RESEARCH Supporting stack) — no repo precedent; first use.
**httpx mocking:** monkeypatch the client factory or inject `httpx.MockTransport` — `respx` is NOT installed; do not add it.

---

### `src/lib/api/useNotificationPreferences.ts` (hook, request-response)

**Analog:** `frontend/src/lib/api/useUserSettings.ts` lines 1-39 (complete file) — copy the whole shape:
```typescript
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "./client";

export type UserSettings = {
  locale: "fa" | "en";
  ...
};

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
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: SETTINGS_QUERY_KEY });
    },
  });
}
```
Substitute path `/api/notifications/preferences/`, key `["notification-preferences"]`, type `{ in_app_enabled: boolean; email_enabled: boolean; telegram_enabled: boolean; lead_time_days: number }`.

### `src/lib/api/useNotifications.ts` (hook, polled request-response)

**Analog:** `frontend/src/lib/api/useAccounts.ts` (module conventions: exported types with Decimal-as-string comments, `const X_PATH` / `const X_QUERY_KEY = [...] as const`, DRF `.results` unwrapping) + `useUserSettings.ts` (invalidate-on-success). Novel elements come from the RESEARCH "Unread-count hook" code example: `refetchInterval: 30_000` (repo-first) and `enabled: status === "authenticated"` via `useAuthStore((s) => s.status)` (store import pattern: `client.ts` line 1 / `AppBar.tsx` line 6). Dropdown list: fetch first page only (render 10 most recent) — do NOT copy useAccounts' follow-`next` pagination loop; D-04 wants only the latest page. Mark-read mutation invalidates BOTH `["notifications", "unread-count"]` and the list key. For the 429-specific copy on the test endpoint, use `apiMutationError` from `client.ts` (lines 9-16) so the Snackbar can branch on `err.status === 429`:
```typescript
export type ApiMutationError = Error & { status?: number; body?: unknown };

export async function apiMutationError(message: string, res: Response): Promise<ApiMutationError> {
  const err = new Error(message) as ApiMutationError;
  err.status = res.status;
  err.body = await res.json().catch(() => null);
  return err;
}
```

### `src/features/notifications/NotificationBell.tsx` (component)

**Analog:** `frontend/src/app/AppBar.tsx` lines 14, 30-37 — the exact IconButton + anchored Menu idiom to copy:
```tsx
const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
...
<IconButton
  aria-label={t("settingsMenuLabel")}
  onClick={(e) => setAnchorEl(e.currentTarget)}
  sx={{ width: 44, height: 44 }}
>
  <MenuIcon />
</IconButton>
<Menu anchorEl={anchorEl} open={!!anchorEl} onClose={() => setAnchorEl(null)}>
```
Wrap the icon in `<Badge color="error">` per 05-UI-SPEC §1a; 44×44 hit target matches the hamburger. Insertion point in `AppBar.tsx`: inside the `status === "authenticated"` fragment (line 28), between `<LanguageToggle />` (line 27) and the hamburger IconButton — DOM order carries RTL mirroring automatically (UI-SPEC §RTL). Loading/error/empty/populated menu states per UI-SPEC §1d; house four-distinct-states style.

### `SettingsPage.tsx` — Notifications section (component, form)

**Analog:** itself — `frontend/src/features/settings/SettingsPage.tsx` lines 12-98. Conventions to extend, not reinvent:
- **RHF setup + hydrate-reset** (lines 21-27): `useForm` with defaults, `useEffect(() => { if (data) reset({...}) }, [data, reset])`.
- **Dirty-gated single Save** (lines 81-85): `<Button variant="contained" disabled={!isDirty} onClick={onSubmit}>`.
- **Submit + Snackbar** (lines 29-37): `mutateAsync` in try/catch, `reset(updated)` on success, `setSnackbar({ open: true, severity })`.
- **Section shape** (lines 43-46): `<Paper sx={{ p: 3, mb: 2 }}><Typography variant="h6" gutterBottom>{t("...")}</Typography>...</Paper>` — the Notifications Paper goes after the Currency section (line 79), before the Save Box (line 81).
- **Controller field** (lines 50-63) — reuse for the three `Switch` toggles (`FormControlLabel control={<Switch .../>}`) and the lead-time `TextField`.
The form now spans TWO endpoints: extend `onSubmit` to PATCH settings and preferences independently, each only when its fields are dirty (`formState.dirtyFields`), per UI-SPEC §2's form-membership rule. Connect/Unlink/Test are immediate actions OUTSIDE the form (own mutations + Snackbars, never touch `isDirty`). Numeric-field conventions (forced `dir="ltr"` via `slotProps={{ htmlInput: { dir: "ltr" } }}`, `toEnglishDigits()` normalization) — copy from the Phase 3/4 amount fields in `frontend/src/features/transactions/AddTransactionDialog.tsx`.

### i18n namespace registration (config)

**Analog:** `frontend/src/i18n/index.ts` lines 5-41 — four touch points per namespace, all mechanical: import both locale JSONs (lines 5-16 style), add to `resources.en` and `resources.fa` (lines 23-38), append `"notifications"` to `ns` (line 41). Copy strings VERBATIM from 05-UI-SPEC.md's Copywriting Contract; English relative-time keys use i18next `_one`/`_other` plural suffixes.

### Frontend tests

**Analog 1 — component test:** `frontend/src/app/AppBar.test.tsx` lines 11-19 (render harness: `I18nextProvider` + `LocaleProvider` + `MemoryRouter`; drive auth via `useAuthStore.setState({ accessToken: "fake", status: "authenticated" })`). NotificationBell tests additionally need a `QueryClientProvider` wrapper — combine with Analog 2's `createWrapper()`.
**Analog 2 — hook test:** `frontend/src/lib/api/useAccounts.test.ts` lines 14-54: `createWrapper()` building a retry-disabled QueryClient, `vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(JSON.stringify({...}), { status: 200 }))`, `renderHook` + `waitFor(() => expect(result.current.isSuccess).toBe(true))`. For `refetchInterval` tests, assert the option's presence/behavior without fake-timer marathons (or use `vi.useFakeTimers()` carefully — no repo precedent; keep minimal).

### Relative-time display (utility)

**Partial analog:** the ≥7-day absolute fallback uses `frontend/src/lib/date/apiDate.ts` lines 28-35 `apiToDateObject(iso, calendar, locale)` exactly as transaction dates do. The bucket logic (just now/minutes/hours/days) is new, hand-rolled per UI-SPEC (no date library, no `Intl.RelativeTimeFormat`); Persian digits via the established `persianDigits.ts` mechanism.

## Shared Patterns

### Ownership / access control
**Source:** `backend/apps/core/models.py` (OwnedModel/for_user) + `backend/apps/core/viewsets.py` (OwnedModelViewSet) + `backend/apps/core/permissions.py` (IsOwner)
**Apply to:** `NotificationEvent`, `Notification`, `TelegramLinkCode`, `NotificationDeliveryLog`(via event FK) models and every list-shaped endpoint. 404-not-403 falls out of `.for_user()` scoping automatically. The 1:1 `NotificationPreference` is the deliberate exception (UserSettings shape — `OwnedModel`'s `related_name="+"` would break `event.owner.notification_preference` reverse access).

### Error/status-code mapping (frontend)
**Source:** `frontend/src/lib/api/client.ts` lines 9-16 (`ApiMutationError` + `apiMutationError`)
**Apply to:** the test-notification mutation (429 → rate-limit copy) and any endpoint returning machine-readable codes. Rendered copy always comes from i18n keys keyed off status/code; response bodies are never echoed into the UI.

### Query invalidation convention
**Source:** `frontend/src/lib/api/useUserSettings.ts` lines 35-37 / `useAccounts.ts` lines 60-62
**Apply to:** mark-read (invalidate count + list), preference save (invalidate preferences), test send (invalidate count + list), telegram link/unlink (invalidate telegram-status).

### Snackbar + dirty-gate + distinct states (frontend house style)
**Source:** `frontend/src/features/settings/SettingsPage.tsx` (Snackbar/dirty-gate), UI-SPEC §1d (loading/error/empty/populated)
**Apply to:** Settings notifications section, bell dropdown, all immediate actions.

### Test fixtures & conventions (backend)
**Source:** `backend/conftest.py` (`api_client`/`alice`/`bob`; autouse `_use_real_email_backend` + `_clear_cache` — see tests section for their Phase-5 consequences) + `test_account_isolation.py` template + `force_authenticate` convention
**Apply to:** every file in `apps/notifications/tests/`.

### Decision-citing docstrings/comments (whole repo)
Every model, viewset, serializer and non-obvious line carries a docstring/comment citing the decision ID (D-xx), pitfall, or spec section that mandates it. New notification code should read the same way.

## No Analog Found

Files where the planner must use 05-RESEARCH.md patterns (all have verbatim-usable code examples there):

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| `apps/notifications/tasks.py` | task | event-driven + batch | Zero Celery tasks exist repo-wide (only `config/celery.py` autodiscovery infra + `config/__init__.py` app import). RESEARCH "Idempotent dispatch task" + "Poll task skeleton" are the templates. |
| `apps/notifications/telegram.py` | service | external HTTP | First external HTTP client in the codebase. RESEARCH Pattern 2 code example. |
| `apps/notifications/channels.py` | service | adapter fan-out | First Protocol-based adapter set. RESEARCH Pattern 1. |
| `apps/notifications/messages.py` | utility | transform | First server-side locale registry. RESEARCH A5 + UI-SPEC `[backend]` copy rows. |
| `TelegramBotState` (singleton model) | model | state | No singleton-row precedent. RESEARCH Pattern 3 (load()/set_last_update_id). |
| `TelegramLinkCode` claim flow | service | atomic claim | RESEARCH "Atomic single-use code claim" example (`queryset.update()` rows-affected). |
| `refetchInterval` badge polling | hook | polled | Repo-first (`app/App.tsx` uses a stock QueryClient). RESEARCH "Unread-count hook" example. |

## Metadata

**Analog search scope:** `backend/apps/{core,users,accounting}`, `backend/config`, `backend/api`, `backend/requirements`, compose files, `.env.example`, `frontend/src/{app,features,lib,i18n}`
**Files scanned:** ~30 read in full or targeted; full backend/frontend file inventories globbed
**Pattern extraction date:** 2026-07-15
