# Deferred Items — Phase 08

Out-of-scope discoveries logged during execution (not fixed in the plan that found them).

## From 08-08 (live E2E)

- **Currency-holding create requires a non-blank `name`, but the AddAssetDialog (08-06) labels `name` optional for the currency kind.**
  - Found during: 08-08 live E2E stage (b).
  - Symptom: submitting a currency holding with an empty name → `POST /api/assets/` returns `400 {"name":["This field may not be blank."]}` → the dialog shows the generic "Couldn't save this asset" error.
  - Root cause: the `AssetSerializer` (08-04) requires `name` non-blank for all kinds, while the dialog (08-06) renders the currency-kind name field as non-required (`required={!isCurrency}`).
  - Scope: pre-existing in 08-06/08-04, NOT introduced by 08-08's route/nav wiring → per the executor scope boundary, logged not fixed here.
  - Suggested fix (future): either default a currency holding's name to its symbol on submit, mark the field required for currency in the dialog, or relax the serializer to allow a blank name and fall back to the symbol server-side.
