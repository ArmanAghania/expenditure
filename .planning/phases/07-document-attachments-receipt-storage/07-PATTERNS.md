# Phase 7: Document Attachments & Receipt Storage - Pattern Map

**Mapped:** 2026-07-17
**Files analyzed:** 24 (new/modified)
**Analogs found:** 23 / 24 (1 no-analog — the presigned SerializerMethodField delivery)

This project has 6 prior phases of tightly-consistent patterns. Every new backend file has a strong same-role analog; the `documents` app is a near-clone of the `cheques`/`recurring` apps (both created Phase 6) sitting on the `core` OwnedModel/OwnedModelViewSet/OwnedPrimaryKeyRelatedField spine. The planner should treat "copy the cheques app, swap the domain" as the backend baseline, and "copy MarkCashedPaidDialog + useCheques" as the frontend baseline.

---

## File Classification

### Backend (new `apps/documents/` app + edits)

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `apps/documents/models.py` | model | file-I/O + CRUD | `apps/accounting/models.py` (Transaction CheckConstraint) + `apps/core/models.py` (OwnedModel) | exact (composed) |
| `apps/documents/serializers.py` | serializer | file-I/O upload + transform | `apps/cheques/serializers.py` + `apps/accounting/serializers.py` (OwnedPrimaryKeyRelatedField, `validate()`) | exact |
| `apps/documents/viewsets.py` | viewset | request-response (multipart) | `apps/cheques/viewsets.py` + `apps/accounting/viewsets.py` | exact |
| `apps/documents/services.py` | service | transform (HEIC→JPEG + thumbnail) | `apps/cheques/services.py` (@transaction.atomic thin-api service) | role-match |
| `apps/documents/validators.py` | utility | transform (sniff + size) | *(no direct analog — new content-sniff util)* | role-only |
| `apps/documents/signals.py` | signal | event-driven (post_delete cleanup) | `apps/notifications/signals.py` (post_save + `transaction.on_commit`) | role-match |
| `apps/documents/apps.py` | config | — | `apps/notifications/apps.py` (`ready()` imports signals) + `apps/cheques/apps.py` | exact |
| `apps/documents/admin.py` | config | — | `apps/cheques/admin.py` / `apps/accounting/admin.py` (`OwnedModelAdmin` + `owner_scoped_fk_fields`) | exact |
| `apps/documents/filters.py` | filter | — | `apps/cheques/filters.py` (declared FilterSet, `Meta.fields`) | exact |
| `apps/documents/migrations/0001_initial.py` | migration | — | `apps/cheques/migrations/0001_initial.py` | exact |
| `api/urls.py` (edit) | route | — | existing `router.register(...)` block | exact |
| `config/settings/base.py` (edit) | config | — | existing `STORAGES["default"]["OPTIONS"]` block | exact |
| `config/settings/base.py` INSTALLED_APPS (edit) | config | — | existing app registration | exact |
| `requirements/base.txt` (edit) | config | — | existing dep-with-comment lines (`django-fsm-2`, `httpx`) | exact |

### Frontend (new shared components + hook + edits)

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `lib/api/client.ts` (edit) | utility | request-response | current `apiFetch`/`withAuth` (lines 31-45) | exact (in-place fix) |
| `lib/api/useAttachments.ts` | hook | CRUD + file upload | `lib/api/useCheques.ts` (typed hooks + invalidation helpers) | exact |
| `features/shared/AttachmentUploader.tsx` | component | file-I/O upload | `features/shared/MarkCashedPaidDialog.tsx` (shared cross-surface) | role-match |
| `features/shared/AttachmentIndicator.tsx` | component | request-response (list-row) | `features/cheques/ChequesPage.tsx` row cluster | role-match |
| `features/shared/AttachmentGallery.tsx` | component | request-response | `MarkCashedPaidDialog.tsx` + gallery grid *(new grid)* | role-only |
| `features/shared/AttachmentLightbox.tsx` | component | request-response (presigned view) | MUI `Dialog`/`Backdrop` *(new — no lightbox analog)* | role-only |
| `features/shared/AttachmentsDialog.tsx` | component | request-response | `features/shared/MarkCashedPaidDialog.tsx` (shared `Dialog` shell) | exact |
| `features/transactions/AddTransactionDialog.tsx` (edit) | component | — | its own current structure (append section before `</DialogContent>`) | exact |
| `features/cheques/AddChequeDialog.tsx` (edit) | component | — | its own current structure (line 412 `</DialogContent>`) | exact |
| `features/cheques/ChequesPage.tsx` + `transactions/TransactionsPage.tsx` (edit) | component | — | ChequesPage row action cluster + Snackbar (lines 199-282, 432-445) | exact |
| `i18n/locales/{en,fa}/attachments.json` | config | — | `locales/{en,fa}/cheques.json` | exact |
| `i18n/index.ts` (edit) | config | — | current ns registration (lines 12-13, 39, 48, 57) | exact |

---

## Pattern Assignments

### `apps/documents/models.py` (model, file-I/O + CRUD)

**Analogs:** `apps/core/models.py` (OwnedModel base), `apps/accounting/models.py` (CheckConstraint XOR pattern), `apps/cheques/models.py` (string-ref FKs to cross-app targets).

**OwnedModel base** — `apps/core/models.py` lines 24-56. `owner`/`created_at`/`updated_at` come from the base; the Attachment MUST subclass `OwnedModel` and MUST NOT redeclare those three fields. Gives `.objects.for_user(user)` and the `.none()`-on-anon guarantee.

**XOR CheckConstraint** — copy the shape verbatim from `apps/accounting/models.py` lines 125-135 (`transfer_group_iff_transfer`):
```python
constraints = [
    models.CheckConstraint(
        condition=(
            models.Q(kind="transfer", transfer_group__isnull=False)
            | (~models.Q(kind="transfer") & models.Q(transfer_group__isnull=True))
        ),
        name="transfer_group_iff_transfer",
    ),
    models.CheckConstraint(condition=~models.Q(amount=0), name="amount_nonzero"),
]
```
For Attachment the exactly-one-target constraint is the RESEARCH-supplied `attachment_exactly_one_target` (07-RESEARCH.md Pattern 1, lines 191-221): `Q(transaction__isnull=False, cheque__isnull=True) | Q(transaction__isnull=True, cheque__isnull=False)`.

**Cross-app FK-by-string-ref** — `apps/cheques/models.py` lines 52-69 shows the project's convention for FKs to other apps' models (string ref `"accounting.Transaction"`, explicit `related_name`, explicit `on_delete`). Attachment's two FKs use `on_delete=models.CASCADE` + `related_name="attachments"` per D-12/RESEARCH.

**Meta ordering + indexes** — every model declares explicit `Meta.ordering` (Phase-1 deferred item; see `apps/cheques/models.py:72`, `apps/accounting/models.py:119-124`). Attachment: `ordering = ["created_at", "id"]` + the two owner-scoped indexes from RESEARCH.

**Note:** `FileField` with no `storage=` auto-uses `STORAGES["default"]` (SeaweedFS) — verified in RESEARCH. The `upload_to` callables (`_attachment_key`/`_thumbnail_key`) are new; they build UUID keys partitioned by `owner_id`, never the client filename (path-traversal defense).

---

### `apps/documents/serializers.py` (serializer, file-I/O upload + transform)

**Analogs:** `apps/accounting/serializers.py` (OwnedPrimaryKeyRelatedField usage, cross-field `validate()`), `apps/cheques/serializers.py` (module docstring style, read-only server-managed fields).

**OwnedPrimaryKeyRelatedField for target FKs** — the exact D-03 cross-owner guard. `apps/accounting/serializers.py` lines 83-89:
```python
account = OwnedPrimaryKeyRelatedField(queryset=Account.objects.all())
category = OwnedPrimaryKeyRelatedField(
    queryset=Category.objects.all(), required=False, allow_null=True
)
income_source = OwnedPrimaryKeyRelatedField(
    queryset=IncomeSource.objects.all(), required=False, allow_null=True
)
```
Attachment maps `transaction`/`cheque` the same way, both `required=False, allow_null=True`. The field itself (`apps/core/serializer_fields.py` lines 25-34) scopes the queryset to `request.user` so a cross-owner/unknown id 400s as "does not exist" (404-not-403 preserved).

**Cross-field `validate()` mirroring a DB constraint** — `apps/accounting/serializers.py` lines 120-187 is the house pattern for validating invariants at the API layer to return a clean 400 instead of an IntegrityError 500. Attachment's `validate()` re-checks exactly-one-target (both/neither → 400 `exactly_one_target`) per RESEARCH Pattern 2.

**read_only_fields for server-managed metadata** — `apps/cheques/serializers.py` lines 51-57 marks `owner`/`status`/`transaction`/timestamps read-only. Attachment marks `owner`, `original_filename`, `content_type`, `size_bytes`, `created_at` read-only (server derives them authoritatively; RESEARCH lines 262).

**`create()` delegating to a service** — RESEARCH Pattern 2 (lines 272-276) pops `file` and calls `services.process_upload(...)`, mirroring how `TransferSerializer`/`ConfirmedCashSerializer` hand validated_data to a service. Presigned `file_url`/`thumbnail_url` are `SerializerMethodField`s returning `obj.file.url` / `obj.thumbnail.url` (see "No Analog Found").

---

### `apps/documents/viewsets.py` (viewset, request-response multipart)

**Analogs:** `apps/cheques/viewsets.py`, `apps/accounting/viewsets.py` (AccountViewSet/CategoryViewSet).

**OwnedModelViewSet subclass** — `apps/cheques/viewsets.py` lines 28-32:
```python
class ChequeViewSet(OwnedModelViewSet):
    queryset = Cheque.objects.all()
    serializer_class = ChequeSerializer
    filter_backends = [DjangoFilterBackend]
    filterset_class = ChequeFilterSet
```
This gives owner-scoping (404-not-403) + `perform_create(owner=request.user)` for free from `apps/core/viewsets.py` lines 22-33 — no manual `.filter(owner=...)`. Attachment adds `parser_classes = [MultiPartParser, FormParser]` and `filterset_fields = ["transaction", "cheque"]` per RESEARCH Pattern 2.

**Filter-backend attachment for `?transaction=`/`?cheque=`** — mirrors `CategoryViewSet` (`apps/accounting/viewsets.py` lines 76-80) using `filterset_fields`, or the declared FilterSet in `apps/cheques/filters.py`.

**Custom `destroy()` returning a scoped status** — `apps/cheques/viewsets.py` lines 34-47 overrides `destroy` with a domain guard. Attachment does NOT need a guard (any owned attachment is deletable), so plain `OwnedModelViewSet.destroy` + the `post_delete` signal handles cleanup. `ProtectedErrorDestroyMixin` (`apps/core/viewsets.py` lines 10-19) is available if a 409 mapping is ever needed but is NOT required here (attachment FKs are CASCADE, not PROTECT).

---

### `apps/documents/services.py` (service, transform)

**Analog:** `apps/cheques/services.py` (the whole file, 47 lines).

**Thin-api `@transaction.atomic` service module** — `apps/cheques/services.py` establishes the convention: a module docstring explaining the cross-boundary responsibility, one focused function, keyword-only args, `@transaction.atomic` decorator, inputs trusted (validation upstream in the serializer):
```python
@transaction.atomic
def cash_cheque(*, cheque, owner, account, category, amount, date, income_source=None, note=""):
    ...
```
Attachment's `process_upload(*, owner, upload, transaction=None, cheque=None)` (RESEARCH Pattern 4, lines 339-364) follows this exact signature style. **Note:** the HEIC/thumbnail work has no DB-rollback dependency, so `@transaction.atomic` is optional here (the object bytes land in S3 before the row is saved) — but the keyword-only, single-responsibility, docstring-first shape is the convention to copy.

**`register_heif_opener()` at app-ready** — see `apps.py` below; the opener must be registered before `Image.open` sees HEIC.

---

### `apps/documents/signals.py` (signal, event-driven post_delete cleanup)

**Analog:** `apps/notifications/signals.py` (lines 30-39, the `queue_dispatch` receiver).

**`@receiver` + `transaction.on_commit` deferral** — the notifications signal is the exact template for "do the side effect only after the DB commit":
```python
@receiver(post_save, sender=NotificationEvent)
def queue_dispatch(sender, instance, created, **kwargs):
    if created:
        transaction.on_commit(lambda: dispatch_notification.delay(instance.pk))
```
Attachment's `_delete_s3_objects` (RESEARCH Pattern 6, lines 397-409) uses `post_delete` instead of `post_save`, and `transaction.on_commit(_cleanup)` where `_cleanup` calls `instance.file.storage.delete(name)` wrapped in try/except (idempotent; never fails the already-committed DB delete). Same `from django.db import transaction` import, same on_commit discipline, same "the whole producer contract is one thing" framing.

---

### `apps/documents/apps.py` (config)

**Analogs:** `apps/notifications/apps.py` (ready() imports signals), `apps/cheques/apps.py` (minimal AppConfig).

**`ready()` importing signals** — `apps/notifications/apps.py` lines 12-14:
```python
def ready(self):
    from . import signals  # noqa: F401
```
Attachment's `ready()` additionally calls `register_heif_opener()` (RESEARCH Pattern 4 lines 320-328) THEN `from . import signals`. Set `default_auto_field = "django.db.models.BigAutoField"` and `name = "apps.documents"` like both analogs.

---

### `apps/documents/admin.py` (config)

**Analogs:** `apps/cheques/admin.py`, `apps/accounting/admin.py`.

**`OwnedModelAdmin` + `owner_scoped_fk_fields`** — `apps/cheques/admin.py` (all 21 lines) is the template:
```python
from apps.core.admin import OwnedModelAdmin, admin_site
from .models import Cheque

class ChequeAdmin(OwnedModelAdmin):
    list_display = (...)
    list_filter = (...)
    owner_scoped_fk_fields = ("linked_account", "transaction")

admin_site.register(Cheque, ChequeAdmin)
```
Attachment: `owner_scoped_fk_fields = ("transaction", "cheque")`. The base (`apps/core/admin.py` lines 21-58) scopes edit-view FK dropdowns to the row owner AND rejects cross-owner saves. Register on `admin_site` (the superuser-gated `SuperuserAdminSite`), never `admin.site`.

---

### `apps/documents/filters.py` (filter)

**Analog:** `apps/cheques/filters.py` (all 18 lines). Declared FilterSet with a module docstring and `Meta.fields = []` (declared filters only). For Attachment the simpler `filterset_fields = ["transaction", "cheque"]` on the viewset (CategoryViewSet style) may suffice; a dedicated FilterSet is the analog if custom filter typing is wanted.

---

### `apps/documents/migrations/0001_initial.py` (migration)

**Analog:** `apps/cheques/migrations/0001_initial.py`. Generate via `makemigrations documents`, do not hand-write. Must be applied to the live dev DB (RESEARCH Pitfall 3 — Compose does not auto-migrate). The CheckConstraint + indexes will appear in the generated migration automatically from the model Meta.

---

### `api/urls.py` (route — edit)

**Analog:** the existing `router.register(...)` block, lines 28-42.
```python
router.register("cheques", ChequeViewSet, basename="cheque")
router.register("recurring-items", RecurringItemViewSet, basename="recurring-item")
router.register("occurrences", OccurrenceViewSet, basename="occurrence")
```
Add `router.register("attachments", AttachmentViewSet, basename="attachment")` + the import from `apps.documents.viewsets`. No literal sub-path ordering concern (attachments has no `@action` literal collisions like notifications lines 44-49).

---

### `config/settings/base.py` (config — edits)

**Analog:** the existing `STORAGES` block, lines 213-227. Add `"querystring_expire": 600` inside `STORAGES["default"]["OPTIONS"]` (RESEARCH Pattern 5 — tighten the 3600 default to 600s). Do NOT use the deprecated `AWS_QUERYSTRING_EXPIRE` alias (RESEARCH State-of-the-Art: use the OPTIONS key). Per RESEARCH line 279, do NOT rely on `DATA_UPLOAD_MAX_MEMORY_SIZE`/`FILE_UPLOAD_MAX_MEMORY_SIZE` for the size cap (they don't cap file uploads) — the 10 MB cap lives in `validators.py`. Register `"apps.documents"` in `INSTALLED_APPS` alongside the other `apps.*` entries.

---

### `requirements/base.txt` (config — edit)

**Analog:** the commented dep lines at the file's tail (lines 22-25 `django-fsm-2`, lines 17-21 `httpx`) — the house style is a dep + a multi-line comment explaining why/how it's used. Append:
```
pillow==12.3.0
pillow-heif==1.4.0
```
with the RESEARCH-supplied comment (lines 91-96) explaining the apt-free / content-sniff rationale. **No Dockerfile change** — `backend/Dockerfile` is `python:3.13-slim` + `pip install -r requirements/${BUILD_ENV}.txt` (lines 1-15); the wheels bundle libheif, no apt line needed (RESEARCH verified). Rebuild `backend`, `celery-worker`, `celery-beat` images (Phase-6 lesson, RESEARCH Pitfall 3).

---

### `frontend/src/lib/api/client.ts` (utility — in-place fix)

**Analog:** its own current `withAuth`, lines 31-45. **The blocker (RESEARCH Pattern 7 / Pitfall 1):** line 38 sets `Content-Type: application/json` unconditionally, which breaks `FormData` multipart. Fix:
```ts
const headers = new Headers(init.headers);
if (!(init.body instanceof FormData)) {
  headers.set("Content-Type", "application/json");
}
if (token) headers.set("Authorization", `Bearer ${token}`);
```
This keeps the single 401→refresh→retry path (a FormData body re-submits on retry). Do not add a separate `apiUpload` helper.

---

### `frontend/src/lib/api/useAttachments.ts` (hook, CRUD + file upload)

**Analog:** `lib/api/useCheques.ts` (all 205 lines).

**Typed hook module shape** — `useCheques.ts` establishes: exported wire types at top (`Cheque`, `ChequeCreatePayload`), a `*_PATH` const (line 67), invalidation helper functions (`invalidateCheques` lines 79-82, `invalidateCashLedger` lines 89-94 — a shared helper "so the set cannot drift"), then `useXQuery`/`useCreateX`/`useDeleteX` hooks each calling `apiFetch` and throwing `apiMutationError` on non-ok.

**Invalidation discipline (D-09 / Phase-4 Pitfall 8)** — `invalidateCashLedger` shows the "invalidate every affected list" convention. `useUploadAttachment`/`useDeleteAttachment` must invalidate BOTH the host list family (`["transactions"]` / `["cheques"]` — so the row indicator refreshes) AND a per-record gallery key (`["attachments", type, id]`). RESEARCH Pattern 7 lines 432-451 gives the exact mutation body.

**FormData mutation** — `mutationFn` builds a `FormData`, `apiFetch("/api/attachments/", { method: "POST", body: fd })` with NO Content-Type (the client.ts fix handles it). Paginated list query follows `useChequesQuery`'s `while (url)` next-follow loop (lines 96-115) if attachments are ever paginated.

---

### `features/shared/AttachmentUploader.tsx` / `AttachmentGallery.tsx` / `AttachmentLightbox.tsx` / `AttachmentsDialog.tsx` (shared components)

**Primary analog:** `features/shared/MarkCashedPaidDialog.tsx` — the precedent for a shared component consumed by BOTH the cheque and (here) transaction surfaces via a discriminator prop. Copy:
- **The shared-component contract** (lines 44-58): a discriminated-union `source`/`target` prop (`{ type: "transaction" | "cheque"; id }`) + explicit `onRecorded`/`onError` callbacks so the host page owns the Snackbar. UI-SPEC §Screen Inventory mandates exactly one implementation of each behavior, `target`-discriminated — this is the MarkCashedPaidDialog model.
- **`useTranslation` with multiple namespaces** (line 92): `useTranslation(["attachments", "transactions", "cheques", "common"])`.
- **MUI `Dialog`/`DialogTitle`/`DialogContent`/`DialogActions` shell** (lines 288-449) for `AttachmentsDialog` and the delete-confirm dialog.
- **Error-branching on `err.status`/`err.body.detail`** (lines 272-285) for upload/delete failure → the right i18n copy.

**AttachmentLightbox** has NO existing analog — it is a new stock-MUI `Dialog`/`Backdrop` + `<img>` build (UI-SPEC §4; zero new dependency). Directional `ChevronLeft`/`ChevronRight` must mirror under RTL (UI-SPEC RTL table). Reference the inherited RTL/icon rules, not a component.

---

### `features/shared/AttachmentIndicator.tsx` + host list-row / Snackbar edits

**Analog:** `features/cheques/ChequesPage.tsx` (row + Snackbar structure).
- **Row action cluster** — lines 199-282: `<ListItem>` → `<Paper sx={{ width: "100%", p: 2, bgcolor: "grey.100" }}>` with an `IconButton` cluster (`DeleteOutlinedIcon` at line 23/269) at the row's logical end. The `AttachmentIndicator` mounts in this same end cluster (UI-SPEC §2). Import glyph style: `import DeleteOutlinedIcon from "@mui/icons-material/DeleteOutlined"` (line 23) — verify the exact `-Outlined` export name per UI-SPEC checker note 7.
- **Snackbar + Undo** — lines 432-445 + the `SnackbarState` type (lines 52-57) + `notify`/`closeSnackbar` helpers (lines 103-106). **Divergence (UI-SPEC §3, note 2):** attachment DELETE gets a confirmation dialog and a NO-Undo success Snackbar — copy the Snackbar plumbing but drop the `action={<Button ... Undo>}` for the delete case (the bytes are irreversibly gone).
- **First Destructive-color action** — the delete-confirm button is `<Button color="error">` (UI-SPEC Color table + note 1). No analog exists (this is the project's first action-color use); follow the UI-SPEC spec directly.

---

### `features/transactions/AddTransactionDialog.tsx` + `features/cheques/AddChequeDialog.tsx` (edits — inline attach)

**Analog:** each dialog's own current structure. `AddChequeDialog.tsx` ends `DialogContent` at line 412 and `DialogActions` at 413; `AddTransactionDialog.tsx` is structurally identical (RHF `useForm`, `onSubmit = handleSubmit(...)`). Append an "Attachments" `Heading`-role section (`AttachmentUploader` in create-mode/staged, + `AttachmentGallery` in edit-mode) BEFORE `</DialogContent>`, per UI-SPEC §"Inline placement". The section adds NO field to the transaction/cheque payload — attachments POST separately after (create) / independently of (edit) the parent save (UI-SPEC create-mode staging).

---

### i18n `attachments.json` + `index.ts` (config — new namespace + edit)

**Analog:** `locales/{en,fa}/cheques.json` (namespace file shape) + `i18n/index.ts` registration.
`i18n/index.ts` needs the identical 4-touch edit the `cheques`/`recurring` namespaces got: import `enAttachments`/`faAttachments` (like lines 12-13), add to the `en`/`fa` `resources` objects (lines 39, 48), and add `"attachments"` to the `ns` array (line 57). The full string inventory (both locales) is already specified in UI-SPEC §Copywriting Contract (lines 207-241) — copy those keys verbatim; counts use i18next `_one`/`_other` in English, single form in Persian.

---

## Shared Patterns

### Owner scoping (404-not-403) — applies to models.py, viewsets.py, serializers.py
**Sources:** `apps/core/models.py` (OwnedModel/OwnedManager, lines 5-56), `apps/core/viewsets.py` (OwnedModelViewSet, lines 22-33), `apps/core/serializer_fields.py` (OwnedPrimaryKeyRelatedField, lines 25-34).
The Attachment model subclasses `OwnedModel`; the viewset subclasses `OwnedModelViewSet`; every target FK uses `OwnedPrimaryKeyRelatedField`. This is the mandatory, non-optional spine — cross-owner reads 404 by queryset scoping, cross-owner target writes 400 as "does not exist". Never write a bare `.filter(owner=...)` or a bare `viewsets.ModelViewSet`.

### `transaction.on_commit` deferred side-effects — applies to signals.py
**Source:** `apps/notifications/signals.py` lines 30-39.
Any post-commit external effect (here: S3 object delete) defers via `transaction.on_commit(...)` so a rolled-back DB delete never touches storage, and pytest's wrapping transaction simply never fires it.

### Thin-api service delegation — applies to serializers.py → services.py
**Source:** `apps/cheques/services.py` + `apps/accounting/serializers.py`'s `TransferSerializer` handoff.
Business logic (file sniff/convert/thumbnail/save) lives in `services.process_upload`, not the serializer/viewset. The serializer validates and delegates; the viewset routes. ARCHITECTURE thin-api mandate.

### TanStack Query invalidation discipline — applies to useAttachments.ts + host pages
**Source:** `lib/api/useCheques.ts` `invalidateCashLedger` (lines 89-94).
A mutation invalidates EVERY affected list key via a shared helper "so the set cannot drift". Upload/delete invalidate `["transactions"]`/`["cheques"]` (row indicator) + `["attachments", type, id]` (gallery).

### Shared cross-surface component — applies to all `features/shared/Attachment*.tsx`
**Source:** `features/shared/MarkCashedPaidDialog.tsx` (discriminated `source` prop + host-owned Snackbar via `onRecorded`/`onError`).
One implementation per behavior, consumed by both Transactions and Cheques via a `target` discriminator.

### apiMutationError typed failures — applies to useAttachments.ts + components
**Source:** `lib/api/client.ts` lines 9-16 (`ApiMutationError` with `status`/`body`), consumed in `MarkCashedPaidDialog.tsx` lines 277-284.
Non-ok mutations throw `apiMutationError`; components branch on `err.status` / `err.body.detail` to pick i18n copy (never echo the response body).

---

## No Analog Found

| File / Concern | Role | Data Flow | Reason |
|----------------|------|-----------|--------|
| Presigned-URL delivery via `SerializerMethodField` returning `obj.file.url` / `obj.thumbnail.url` | serializer method | file-I/O delivery | No prior phase serves object-storage bytes; this is the first `default_storage.url(..., expire=)` consumer. Use RESEARCH Pattern 5 (lines 380-385) directly. Owner check is structural (only serialized from the owner-scoped queryset). |
| `apps/documents/validators.py` content-sniff (Pillow decode + `%PDF-` magic + size cap + `MAX_IMAGE_PIXELS`) | utility | transform | No content-sniffing exists in the codebase (first upload feature). Use RESEARCH Pattern 2 `sniff_and_validate` (lines 281-303) + Pitfall 2 decompression-bomb guard. |
| `AttachmentLightbox.tsx` (stock MUI `Dialog`/`Backdrop` + `<img>` + mirrored chevron nav) | component | presigned view | No lightbox/image-viewer precedent. Build from UI-SPEC §4 + the inherited RTL directional-glyph rule; zero new dependency. |

The planner should source these three from 07-RESEARCH.md / 07-UI-SPEC.md rather than a codebase analog. Everything else has a strong same-role analog above.

---

## Metadata

**Analog search scope:** `backend/apps/{core,accounting,cheques,recurring,notifications}/`, `backend/config/settings/base.py`, `backend/api/urls.py`, `backend/requirements/`, `backend/Dockerfile`, `frontend/src/lib/api/`, `frontend/src/features/{shared,cheques,transactions}/`, `frontend/src/i18n/`.
**Files scanned:** ~28 read in full or targeted.
**Pattern extraction date:** 2026-07-17
