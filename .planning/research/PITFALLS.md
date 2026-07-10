# Pitfalls Research

**Domain:** Bilingual (Persian/English) personal finance / expense tracker — Django + React + PostgreSQL + Redis + Celery + self-hosted S3-compatible storage, Docker Compose, Iranian finance features (cheques, gold/currency/TSE pricing, Jalali calendar)
**Researched:** 2026-07-10
**Confidence:** MEDIUM-HIGH (financial data modeling, Celery, Django multi-tenancy, RTL/i18n, Docker Compose are HIGH — well-documented, cross-verified; Iran-specific data source behavior and gamification psychology are MEDIUM — thinner sourcing, more inference)

## Critical Pitfalls

### Pitfall 1: Money stored/computed as float instead of Decimal

**What goes wrong:**
Balances, transaction amounts, cheque amounts, and asset valuations get stored or manipulated as `float`/`FloatField` (or as JS `number` on the frontend) somewhere in the pipeline. Rounding error accumulates silently — `0.1 + 0.1 + 0.1 != 0.3` — and produces balances that are off by fractions of a Rial/Toman that compound over thousands of transactions until reports don't reconcile.

**Why it happens:**
Floats are the path of least resistance — ORM serializers, DRF `FloatField`, and frontend JS all default to native numbers. Iranian Toman/Rial amounts are also large integers (millions of Rials), which tempts developers into "it's just an integer, precision doesn't matter" thinking, ignoring that gold-gram and crypto amounts need real fractional precision (e.g. 0.015 BTC, 1.75 grams of gold).

**How to avoid:**
- Use Django `DecimalField` with explicit `max_digits`/`decimal_places` for every monetary and quantity column (amounts, prices, exchange rates, asset quantities).
- Never let a value pass through `float()` anywhere in the calculation chain — including Celery tasks calling third-party price APIs, which often return floats/JSON numbers; convert to `Decimal` via `Decimal(str(x))` immediately at the ingestion boundary, never `Decimal(x)` on a float.
- On the frontend, transmit money as strings (not JS numbers) over the API and use a decimal-safe library (e.g. `decimal.js` or `big.js`) for any client-side arithmetic/display; avoid doing money math in JS floats even for display-only sums.
- Pick currency-appropriate `decimal_places`: Rial/Toman amounts likely need 0 decimal places (or 2 if sub-unit tracking matters), gold needs 3-4 (grams), crypto needs 8+.

**Warning signs:**
- Any `FloatField` in models for amount/price/quantity/rate.
- `float()` calls anywhere near money in serializers, Celery tasks, or price-fetch adapters.
- Balance discrepancies that appear only after many transactions, or that differ between backend-computed totals and frontend-summed totals.

**Phase to address:**
Foundation / data model phase (before any transaction, account, or asset model ships) — this is a schema decision that is expensive to retrofit once real user data exists.

---

### Pitfall 2: Mutable exchange-rate/price references break historical reports

**What goes wrong:**
A transaction or asset valuation stores only a foreign-key reference to a "current rate" row (or worse, always computes conversions live against today's rate) instead of snapshotting the rate used at the time of the transaction. Months later, historical reports (net worth over time, past month's spending in default currency) silently recompute with today's exchange rate, making past reports change every time someone views them — destroying trust in "what did I actually have on that date."

**Why it happens:**
It's simpler to have one `ExchangeRate` table with the latest rate per currency pair and join to it, rather than denormalizing/snapshotting the rate onto each transaction/valuation row at write time. This works fine in a demo (only "now" is ever viewed) and silently breaks the moment historical reporting is exercised.

**How to avoid:**
- Follow ledger/accounting best practice: treat rate history as an **append-only, immutable log** — never update an existing exchange rate row, only insert new ones with a timestamp.
- Every transaction/asset-valuation record that involves a currency conversion stores its own snapshot of the rate used (`rate_at_transaction_time`, denormalized), not just an FK to a mutable "current rate."
- Corrections to a wrong historical rate are done via a new reversing/correcting entry, never an in-place edit of the original rate or converted amount — preserves auditability.
- When displaying "net worth as of date X," the app should be able to reconstruct that day's picture entirely from snapshotted rates, independent of what the `ExchangeRate` table looks like today.

**Warning signs:**
- Reports change values when viewed on different days despite no new transactions in the reported period.
- Transaction/valuation model has an `exchange_rate` foreign key pointing at a mutable "latest rate" table rather than a decimal value/snapshot on the row itself.
- No `as_of` or `effective_at` timestamp on rate records.

**Phase to address:**
Data model / foundation phase for the snapshot pattern itself; must be locked in before the asset-pricing/multi-currency phase starts writing valuation history, since retrofitting requires backfilling historical rates that may no longer be recoverable.

---

### Pitfall 3: Timezone and calendar-boundary bugs in due-date calculations

**What goes wrong:**
Cheque/installment due dates, "next month" predictions, and streak/reminder logic mix naive and timezone-aware datetimes, or mix Jalali-month boundaries with Gregorian-month boundaries inconsistently. A cheque due "Esfand 29" (last day of Persian year, only exists in some years) or a reminder computed in UTC but displayed/evaluated in `Asia/Tehran` fires a day early/late — either annoying (early reminder) or serious (a bounced-cheque risk if the user thinks they have one more day).

**Why it happens:**
Django's `USE_TZ=True` stores everything in UTC by default, which is correct, but "due date" fields for cheques/bills are conceptually **calendar dates**, not instants — they shouldn't be datetimes at all. Once a `DateTimeField` is used for what's semantically a date, timezone conversion at render time can shift the displayed date across a day boundary depending on server vs. user timezone assumptions. Layered on top of Jalali/Gregorian dual-calendar conversion, this becomes two compounding sources of off-by-one errors.

**How to avoid:**
- Use `DateField` (not `DateTimeField`) for anything that is conceptually a calendar day: due dates, cheque dates, installment dates, streak "day" markers. Dates have no timezone; don't give them one.
- Pin the app's semantic timezone to `Asia/Tehran` for any date-boundary logic (e.g., "did the user log something today") regardless of `USE_TZ`, since the user's financial "day" is Tehran-local, not server-local or browser-local by default — but confirm with actual UX target (single user now, Tehran-based) rather than assuming.
- For Jalali edge cases (leap years — Esfand has 29 or 30 days depending on year), rely on a maintained conversion library rather than hand-rolled month-day arithmetic; validate stored Jalali due dates convert back to a valid Gregorian date round-trip in tests.
- Store all dates in the DB as Gregorian (this is what `django-jalali`/`jdatetime`-based approaches recommend) and convert to Jalali only at the display/serialization layer — never store a Jalali date as the source of truth in Postgres.

**Warning signs:**
- Any `DateTimeField` used for a due date, installment date, or cheque date.
- Reminder/notification timing that references `datetime.now()` without an explicit timezone anchor.
- Manual Jalali↔Gregorian arithmetic (`+30 days` hacks) instead of using a conversion library's calendar-aware add/subtract.

**Phase to address:**
Foundation/data-model phase for the DateField-vs-DateTimeField decision; Jalali calendar-support phase for the conversion-library integration and leap-year test coverage.

---

### Pitfall 4: Jalali/Gregorian dual-calendar storage and library-boundary bugs

**What goes wrong:**
The two most common concrete bugs: (1) a `JDateTimeField`-style default like `datetime.now()` gets stored/displayed as a Gregorian date instead of being converted, confusing users who expect everything in Jalali; (2) fixtures/backups/migrations save dates in Jalali format while Django's internal expectations are Gregorian, causing `ValidationError` on load if the Jalali date has no valid Gregorian equivalent (or vice versa) — and separately, `jdatetime.datetime` is not an instance of `datetime.datetime`, so any code doing `isinstance(x, datetime.datetime)` checks (serializers, admin, generic form widgets) can silently misbehave when handed a Jalali object.

**Why it happens:**
Teams reach for `django-jalali`/`jdatetime` for convenience widgets but don't establish a single clear rule for "database format is always Gregorian; Jalali only exists at the presentation boundary." Once Jalali objects leak into business logic (not just display), every consumer of that value needs to know which calendar it's in.

**How to avoid:**
- Hard rule: PostgreSQL columns are always Gregorian (`DateField`/`DateTimeField`, standard Django types). Jalali conversion happens only in serializers/templates/frontend formatting, using a well-maintained library (verify current maturity/maintenance status of `django-jalali`/`jdatetime` and `jalaali-js` or equivalent JS library before adopting — do not assume unmaintained forks are safe).
- Never use `jdatetime.datetime.now()` (or similar) as a Django model `default=` — use `auto_now_add`/`auto_now` on the Gregorian field, and derive the Jalali display value on read.
- Write round-trip tests: for every date the user can input in Jalali, convert to Gregorian, store, reload, convert back to Jalali, and assert equality — specifically covering Esfand 29/30 leap-year boundaries and year-end (Nowruz) transitions.
- On the frontend, pick one Jalali JS library and use it consistently for both display and any client-side date math (e.g. computing "days until due") — don't mix a Jalali library for display with native `Date` for calculation.

**Warning signs:**
- Fixtures or seed data containing Jalali-formatted date strings.
- `isinstance(..., datetime.datetime)` checks anywhere near a Jalali-aware field.
- Two different Jalali libraries in use (one backend, one frontend) with different leap-year rule implementations — verify they agree, since Jalali leap-year algorithms have historically had subtle disagreements between implementations.

**Phase to address:**
Dedicated Jalali/Gregorian calendar-support phase, ideally early (it touches every date-bearing model), with explicit round-trip test coverage before other date-dependent features (cheques, installments, predictions) build on top of it.

---

### Pitfall 5: Asset-price scraping treated as a reliable API instead of a fragile, ToS-uncertain dependency

**What goes wrong:**
Gold/currency (tgju.org-style) and Tehran Stock Exchange (TSETMC) data sources are, per the research, predominantly accessed via **unofficial scraping or reverse-engineered endpoints** — there is no confirmed official, rate-limited, ToS-documented public API for either. Multiple community libraries exist (tgju-api, tsetmc-api, tse-client, etc.) all built by reverse-engineering the sites' internal endpoints, and TSETMC is documented to intermittently return HTTP 403 and require retry — indicating active anti-scraping measures or at least brittle infrastructure. Building the price-fetch pipeline as if these were stable, versioned APIs (no fallback, no staleness handling, tight coupling to one markup structure) means the feature breaks the moment the source changes its HTML/JSON shape or blocks the request pattern — and there is unresolved legal/ToS risk in scraping Iranian financial sites that hasn't been independently verified (confidence: LOW on the legal question specifically — this needs a targeted ToS review, not assumption either way).

**Why it happens:**
Community libraries make it look like "just an API call," hiding that they're built on scraping. Under deadline pressure, developers wire the happy path (source is up, markup unchanged) and defer error handling.

**How to avoid:**
- Design the pricing subsystem around an explicit **source adapter interface** with per-source health tracking (`last_successful_fetch_at`, `last_price`, `is_stale`) from day one — never let a price-fetch failure propagate into "no price shown" or a crash; always fall back to last-known price with a visible "stale" indicator in the UI (this is already called out as a project constraint in PROJECT.md — treat it as non-negotiable, not a nice-to-have).
- Treat each external source (tgju-style, TSETMC, crypto exchange API) as independently unreliable — one source going down (403s, markup change, IP-based rate limiting) must never block or fail the fetch for other asset types.
- Rate-limit and back off proactively (jittered exponential backoff) rather than reactively — assume aggressive polling will get the app blocked, especially against Iran-hosted sites that may have Cloudflare/anti-bot layers.
- Flag the legal/ToS question explicitly as an open item for the user to resolve before relying on scraping tgju.org/TSETMC in a way that's exposed to other users later (multi-tenant future) — self-hosted/single-user personal use has different risk exposure than a service scraping on behalf of many.
- Prefer official APIs where they exist (some crypto exchanges have clear, documented, rate-limited APIs — use those, don't scrape crypto prices) and reserve scraping specifically for the gold/currency/TSE sources that apparently lack one.

**Warning signs:**
- Price-fetch code parses HTML or an undocumented JSON shape with no version/schema check.
- A single failed source fetch throws an exception that kills the whole price-refresh task run for all asset types.
- No `is_stale`/`last_updated` concept surfaced anywhere in the UI — prices displayed as if always fresh.

**Phase to address:**
Asset-pricing/integration phase — should be scoped as its own phase specifically because of this fragility, with "graceful degradation" as an explicit acceptance criterion, not bundled into general asset-tracking CRUD.

---

### Pitfall 6: Celery price-fetch/prediction tasks are not idempotent and one bad run causes retry storms

**What goes wrong:**
A periodic price-refresh task (Celery Beat) is written assuming it always succeeds and always runs on schedule. When a source times out or rate-limits, naive retry logic (unbounded retries, no backoff, or `autoretry_for` with default settings) causes a burst of retries that hits the same rate-limited endpoint even harder, deepening the block. Separately, if the task isn't idempotent (e.g., it appends a new price row unconditionally rather than upserting per timestamp), a retried task can create duplicate price entries, corrupting "latest price" logic and historical charts.

**Why it happens:**
Celery's retry mechanics are easy to bolt on (`self.retry()`, `autoretry_for`) without designing for what happens when many workers/beats retry simultaneously, and idempotency is often an afterthought since the "happy path" test (source responds, task runs once) never surfaces the duplicate-write or retry-storm behavior.

**How to avoid:**
- Design every periodic task to be idempotent by construction: upsert on a natural key (e.g., `(asset_source, asset_symbol, fetched_at_rounded_to_interval)`) rather than blind insert.
- Use exponential backoff with jitter on retries (`retry_backoff=True, retry_jitter=True` in Celery), and cap `max_retries` — a source being down for an hour should degrade to "stale" (per Pitfall 5), not retry indefinitely.
- Split the "fetch all asset prices" job into **one task per asset-type/source** (not one monolithic task looping over all sources) so one source's failure/backoff doesn't block or delay the others — this also sidesteps Celery chord/group partial-failure ambiguity (chords fail the whole callback on any hard task failure; there's no built-in "partial success" semantics), by having each source task independently update its own staleness state rather than relying on a fan-in callback to aggregate success.
- Add a periodic "scheduler sanity" check task that verifies Celery Beat itself hasn't drifted (compare `last_run_at` vs. expected cadence) — beat schedule drift silently degrades price freshness over weeks without an obvious crash to alert on.
- Guard cross-worker races with a short-lived Redis lock (or `Task.apply_async(..., countdown=...)` with dedupe key) so overlapping beat schedules or manual re-triggers can't run the same fetch concurrently.

**Warning signs:**
- Duplicate price rows for the same asset/timestamp appearing in the DB.
- Task retry counts spiking in Celery monitoring (Flower/logs) correlated with a single external source being down.
- "Last updated" timestamps for prices silently falling further and further behind without any error being surfaced.

**Phase to address:**
Asset-pricing/integration phase (task design) and a background-jobs/infrastructure phase for the Beat health-check/drift-detection tooling — the per-source task split should be an architectural decision made before the first price-fetch task is written, not refactored in later.

---

### Pitfall 7: Missing tenant/user scoping leaks data across users (querysets, admin, Celery task context)

**What goes wrong:**
Even though there's only one user today, the project is explicitly built multi-tenant-capable from day one. The single most common and most dangerous Django multi-tenancy bug is a missing `.filter(user=request.user)` (or tenant-scoped manager) somewhere in the codebase — most often in: (a) a view/viewset that forgets the filter under deadline pressure, (b) the Django admin, where a `ModelChoiceField`/`ForeignKey` dropdown defaults to showing **all** rows across all users unless explicitly scoped, and (c) a Celery task that receives just an `object_id` (e.g., "refresh this asset's price") without re-validating that the object belongs to the user who queued it — meaning a second user's task could theoretically access or overwrite the wrong tenant's data if IDs aren't strictly scoped end-to-end.

**Why it happens:**
Row-based (shared-database, `tenant_id`/`user_id` column) isolation — the natural default for this project's scale — has no structural enforcement: every query, every admin registration, every Celery task payload must remember to filter. As the codebase grows, this becomes the kind of thing that gets missed once, and because there's only one real user in dev/test, a missing filter produces *zero visible symptoms* until a second user exists — meaning it can ship silently broken.

**How to avoid:**
- Build a base queryset manager (or use a library like `django-scopes`) that scopes all reads to the current user by default, rather than relying on every view remembering `.filter(user=...)` individually — make the safe path the default path, not an opt-in.
- Explicitly audit and scope every Django admin `ModelAdmin` registration for user-owned models (accounts, transactions, cheques, assets, goals) — either restrict admin visibility to superusers only with mandatory per-object filtering, or exclude sensitive models from admin entirely for now, since Django admin is called out as the most dangerous default leak vector in a multi-tenant app.
- For Celery tasks, always pass `user_id` explicitly and re-derive/re-validate ownership inside the task body (re-fetch `Account.objects.filter(user_id=user_id, id=account_id)`) rather than trusting an unscoped `object_id` alone — never assume the queueing context guarantees the task body's DB access is scoped.
- Since there's genuinely only one user today, write at least one integration test per user-owned model that creates two users and asserts cross-user query/API isolation now, even though it's not yet "needed" — this is the shortcut most likely to be skipped precisely because it's invisible with one user, and this project has explicitly chosen not to take that shortcut.
- Consider PostgreSQL Row-Level Security (RLS) as a defense-in-depth layer if/when the app approaches real multi-user usage — application-level filtering is "a lock that only works if everyone remembers to close it," RLS enforces it at the DB layer regardless of application bugs. Not necessarily needed for v1 single-user, but worth flagging as a hardening step before onboarding real second users.

**Warning signs:**
- Any `Model.objects.all()` or `.filter(...)` without a user/tenant clause in a view, serializer, or Celery task touching user-owned data.
- Django admin showing cross-user dropdowns/lists without `list_filter`/`get_queryset` overrides.
- Celery task signatures that take only an object ID, not a user ID + object ID pair.

**Phase to address:**
Foundation/auth phase (base manager/scoping pattern, admin audit) established before any user-owned model ships; revisit explicitly before any milestone that plans to onboard a second real user.

---

### Pitfall 8: RTL/i18n breakage points beyond "just flip the layout"

**What goes wrong:**
Persian RTL support is treated as a CSS `direction: rtl` toggle, but several distinct failure modes surface independently: (1) directional icons (back/forward arrows, chevrons) don't mirror while non-directional icons (search, calendar) get wrongly mirrored; (2) physical CSS properties (`margin-left`, `padding-right`, `text-align: left`) don't flip automatically, causing broken spacing/alignment specifically in RTL mode; (3) mixed-direction content — an English bank name, IBAN, or crypto ticker embedded in a Persian sentence/label — causes "punctuation jumping" or number/text reordering (Unicode Bidi Algorithm quirks) if not wrapped in a bidi-isolation element; (4) numeral formatting is ambiguous — Persian UI conventionally uses Persian/Eastern Arabic-Indic digits (۰۱۲۳...) for display but the underlying data, form inputs, and any arithmetic must stay in ASCII digits, and naively formatting numbers with `toLocaleString('fa-IR')` can silently produce Persian digits that then get parsed incorrectly if fed back into a form input expecting ASCII; (5) form validation error messages need full translation and correct text direction — an English validation message rendering LTR inside an otherwise RTL form looks broken and unprofessional.

**Why it happens:**
RTL is usually only tested by toggling `dir="rtl"` on the root element and eyeballing the homepage, not by exercising every input, financial figure, and mixed-language string in the app (bank names, cheque payee names in Latin script, currency codes) which is exactly this app's actual content profile.

**How to avoid:**
- Use CSS logical properties (`margin-inline-start`, `padding-inline-end`, `border-inline-start`, `text-align: start`) everywhere instead of physical properties (`margin-left`, `text-align: left`) — this alone resolves the majority of RTL layout bugs and works correctly in both directions without duplicated CSS.
- Wrap any dynamic/mixed-language content (bank names, English asset tickers, cheque payee names typed in Latin script) in `<bdi>` or apply `unicode-bidi: isolate` so it doesn't corrupt surrounding Persian text flow.
- Decide explicitly and document: do monetary figures display in Persian digits or ASCII digits in the Persian locale? (Common Iranian fintech convention varies — verify against user expectation rather than assuming.) Whatever is chosen, keep the **stored/transmitted value always ASCII digits**; only the final render step in the UI applies Persian numeral formatting, and any user-input field must normalize Persian digits back to ASCII on submit (Persian keyboards often type Persian digits directly).
- Mirror only genuinely directional icons (arrows, "back," progress indicators); explicitly do not mirror icons like magnifying glass, calendar, or brand/logo marks.
- Ensure every user-facing string, including validation errors, toast notifications, and empty-states, goes through the i18n layer — don't hardcode any English fallback string that could leak into the Persian UI.

**Warning signs:**
- Grep for physical CSS properties (`margin-left`, `padding-right`, `float: left`) in component styles — each is a candidate RTL bug.
- Any place a raw JS `Number`/`toLocaleString` result gets fed directly into an `<input>` without normalization.
- Untranslated strings (hardcoded English) surfacing when locale is set to `fa`.

**Phase to address:**
i18n/RTL phase — but the CSS logical-properties convention should be adopted from the very first UI component, not retrofitted; a late RTL pass on a physical-properties-based component library is a near-total rewrite of styling.

---

### Pitfall 9: Docker Compose dev/prod divergence and startup-order races

**What goes wrong:**
The dev Compose file (hot-reload volumes, `DEBUG=True`, exposed ports for every service, no health checks) and the "production" Compose file drift into two different systems that are never both tested — e.g., dev works because Django's `depends_on` just waits for the Postgres *container* to start, not for Postgres to actually accept connections, so a fresh `docker compose up` intermittently fails on the Django/Celery containers with connection-refused errors on Postgres/Redis, especially on first boot when Postgres is still running initdb. Separately, object storage (Garage/SeaweedFS) has non-trivial first-boot bootstrapping (Garage requires a generated `node_key` and manual layout/bucket setup outside of just "start the container"; SeaweedFS needs multiple coordinated processes — master, volume, filer, S3 gateway) that "docker compose up" alone doesn't fully automate, so it looks broken on fresh clone even though the compose file is "correct."

**Why it happens:**
`depends_on` in Compose only waits for container start, not service readiness, unless paired with `condition: service_healthy` health checks — a gap that's easy to miss since it works fine on a warm rebuild (services already have data/cache) and only bites on a truly cold start. Self-hosted S3-alternatives are also less mature/more manual than MinIO's single-binary simplicity, so setup guides assume more manual steps than a typical "just works" Compose demo implies.

**How to avoid:**
- Add explicit health checks for every stateful service (`pg_isready` for Postgres, `redis-cli ping` for Redis, an HTTP/API check for the object storage gateway) and use `depends_on: condition: service_healthy` for Django/Celery so they wait for real readiness, not just container start.
- Use named volumes for Postgres data, Redis persistence (if enabled), and object storage data from the very first Compose file — verify `docker compose down` (without `-v`) preserves data across restarts as part of initial setup validation, not just assumed.
- Script/automate the object storage bootstrap (bucket creation, access-key generation for Garage; master/volume/filer/S3-gateway wiring for SeaweedFS) as an idempotent init container or entrypoint step rather than a manual "run this command once" README step — manual one-time setup steps get forgotten on fresh environments (new dev machine, disaster recovery, CI).
- Keep dev and prod Compose files as a **base + override** pair (`docker-compose.yml` + `docker-compose.override.yml`/`docker-compose.prod.yml`) sharing the same service definitions and health checks, differing only in volumes (bind-mount source in dev), `DEBUG`/env vars, and exposed ports — never maintain two independently-hand-written full Compose files that can silently diverge.
- Never expose Postgres/Redis ports to the host network in the prod configuration; only the reverse proxy/app should be reachable externally.

**Warning signs:**
- `docker compose up` succeeds on warm restart but fails intermittently on a truly fresh `docker compose down -v && docker compose up` (cold start).
- Any service using `depends_on` without a `condition:` clause where startup order actually matters.
- A README step that says "run this command once after first startup" for object storage bucket/key setup — a sign the bootstrap isn't automated.

**Phase to address:**
Infrastructure/Docker Compose foundation phase, established and cold-start-tested before feature phases begin (every subsequent phase depends on a reliable local dev environment); revisited once more in a deployment-hardening phase before any real production/multi-user usage.

---

### Pitfall 10: Gamification mechanics that punish rather than encourage, especially for a solo user

**What goes wrong:**
Streaks, badges, and "budget discipline" scoring are lifted from consumer engagement-app playbooks (Duolingo-style loss-framed streak notifications, "you broke your streak!" guilt messaging, sad-mascot imagery) without adapting them to a personal-finance context where the user is not a game player but someone managing real money stress. This can make the app feel patronizing (congratulating an adult for logging one expense) or actively anxiety-inducing (punishing a missed day of logging as if it were a moral failure), and for a single/small user base, leaderboard or social-comparison mechanics have no one to compare against, making them dead weight rather than motivating.

**Why it happens:**
Gamification frameworks default to loss-aversion mechanics (streak breaks, urgency) because they're proven to drive engagement metrics in ad-supported/consumer apps — but this project isn't optimizing for engagement-as-a-KPI, it's a personal tool where the "customer" and the "product owner" are the same person, so engagement-maximizing dark patterns have no upside and real downside (the user resents their own tool).

**How to avoid:**
- Frame streaks and badges as **neutral/positive-only reflection**, not loss-framed pressure: show "12-day logging streak" as a fact, not "don't lose your streak!" with urgency styling; allow a missed day to pause rather than zero-out a streak (a "streak freeze" concept), since real financial life has legitimate gaps (travel, illness) that shouldn't feel punished.
- Avoid guilt/shame-based copy or imagery entirely (no sad mascots, no red "you failed" banners) — the tone should read as a calm dashboard, not a game trying to re-engage a lapsed player.
- Skip leaderboard/social-comparison mechanics given the single/small-user context described in PROJECT.md — they have no function without other players and add complexity for no payoff; revisit only if the app later onboards many unrelated users who'd want opt-in comparison.
- Tie badges/points to genuinely useful financial behaviors already in the requirements (staying under a category budget, hitting a savings goal) rather than vanity metrics (login count) — this keeps gamification in service of the app's actual value ("know where your money is going") instead of becoming the point of the app.
- Make all gamification elements dismissible/mutable in settings — a user who finds streak tracking stressful should be able to turn it off without losing the underlying budget/goal-tracking functionality it's attached to.

**Warning signs:**
- Any copy using loss-framing ("Don't break your streak!") or shame language.
- Streak/badge logic that's tightly coupled to core functionality (can't disable gamification without breaking budget tracking).
- Design mockups including a leaderboard or "compare to other users" feature for what's currently a single/small user base.

**Phase to address:**
Gamification phase — should be scheduled **after** core financial tracking is solid and valuable on its own, not as a phase that the app's core value depends on; gamification should be additive polish, not load-bearing.

---

## Technical Debt Patterns

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|-----------------|------------------|
| Using `FloatField` for a "just display" price/quantity field | Faster to prototype | Precision bugs surface later once arithmetic touches it; hard to retrofit across all consumers | Never for anything that will ever be summed, converted, or compared |
| Single monolithic "fetch all asset prices" Celery task instead of per-source tasks | Simpler to write initially | One source's failure/rate-limit blocks/delays all others; harder to add new sources later | Only for a throwaway prototype, never past the asset-pricing phase |
| Storing Jalali dates directly in the DB instead of Gregorian + conversion layer | Avoids writing a conversion layer immediately | Breaks Django's date tooling, migrations, fixtures, and any Gregorian-based library (charts, date-range queries) | Never |
| Skipping the two-user isolation test because there's only one real user | Saves test-writing time now | Missing-filter bugs ship invisibly and surface only when a second user exists, potentially as a live data leak | Never, per explicit project constraint (multi-tenant from day one) |
| Manual one-time README step for object storage bucket bootstrap | Faster to get Compose running once | Breaks on every fresh clone/new machine/CI run; someone eventually skips the step and gets a confusing failure | Only for a personal single-machine dev-only setup, never for anything shared or handed off |
| Loss-framed streak copy borrowed from a gamification template/library | Faster to ship a "proven" engagement pattern | Actively alienates a solo user managing real financial stress; erodes trust in a tool meant to reduce anxiety, not add it | Never for this specific product; may be fine in a different, explicitly game-like context |

## Integration Gotchas

| Integration | Common Mistake | Correct Approach |
|--------------|-----------------|-------------------|
| tgju.org-style gold/currency source | Treating scraped/reverse-engineered endpoint as a stable versioned API with no schema-change detection | Build a source-adapter with markup/shape validation, fail soft to "stale" on parse mismatch, and monitor for silent shape drift |
| Tehran Stock Exchange (TSETMC) | Polling aggressively without backoff; not handling documented intermittent HTTP 403 | Jittered exponential backoff, treat 403 as retryable-with-delay not fatal, cap request rate conservatively |
| Crypto exchange price APIs | Scraping crypto prices when official, documented, rate-limited APIs exist | Use the official API for crypto specifically; reserve scraping for sources that genuinely lack one |
| Self-hosted S3-compatible storage (Garage/SeaweedFS) | Assuming MinIO-equivalent single-binary simplicity; skipping bucket/key bootstrap automation | Automate bucket/access-key provisioning as part of Compose startup (init container/entrypoint script), test presigned URLs and multipart behavior explicitly since S3-compatible implementations diverge on edge cases |
| Telegram Bot API (notifications) | Not handling bot API rate limits or user having blocked/never-started the bot | Queue notification sends through Celery with retry/backoff, detect and surface "user hasn't started bot" state rather than silently failing sends |
| django-jalali / jdatetime | Using a Jalali datetime object as a Django model `default=`, or letting Jalali objects leak past the presentation layer | Gregorian-only in the DB and business logic; convert to Jalali only at serialization/display boundary |

## Performance Traps

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|-----------------|
| Recomputing net-worth/aggregate balances live on every request by summing all historical transactions | Dashboard load time creeps up as transaction history grows | Maintain denormalized running-balance snapshots (per account, per period) updated incrementally on write, recomputed lazily/async if drift detected | Noticeable once a user has a few years of transaction history (thousands of rows per account) |
| One Celery Beat task looping synchronously over every asset a user holds to fetch prices | Price refresh cycle takes longer as more assets/users are added; a slow source delays fresh prices for unrelated assets | Fan out per-asset-type (or per-source) tasks so one slow/blocked source doesn't serialize behind others | Becomes noticeable with more than a handful of tracked assets or once multi-user; will not "break" functionally until then but degrades freshness |
| Unbounded historical price-history table with no downsampling for charts | Chart queries and exports slow down as price snapshots accumulate over months/years | Retention/downsampling strategy for old price history (e.g., keep daily granularity beyond N months instead of every fetch interval) | Matters once price-fetch interval is frequent (e.g., every few minutes) sustained over a year+ |
| Django admin list views on transaction/price tables without pagination tuning or select_related | Admin becomes slow to load as row counts grow | Use `list_select_related`, sensible `list_per_page`, and index the fields used in admin filters | Noticeable in the thousands-of-rows range, worse if admin is used for support/debugging regularly |

## Security Mistakes

| Mistake | Risk | Prevention |
|---------|------|------------|
| Django admin exposing cross-user financial data without per-object scoping | A single admin account (or a compromised admin session) sees/edits every user's accounts, cheques, balances | Scope all user-owned model `ModelAdmin.get_queryset` to the requesting admin's permissions, or exclude sensitive models from the default admin surface |
| Celery task payloads containing only an object ID, trusting the queueing context for authorization | A task processing an ID from a stale/replayed message could act on the wrong user's data if IDs aren't re-validated | Always pass and re-check `user_id` ownership inside the task body, not just at enqueue time |
| Storing uploaded receipt/document images in the S3-compatible bucket with predictable/sequential object keys and no per-object access control | Guessable URLs could expose another user's uploaded financial documents (receipts, cheque images) | Use unguessable (UUID-based) object keys, and serve via signed/presigned URLs scoped to the owning user rather than public bucket ACLs |
| Logging full exchange-rate/price-fetch responses (which may include upstream request details) or transaction payloads at debug level in a shared log aggregator | Sensitive financial detail or upstream-source request patterns leak into logs accessible beyond the app | Redact/limit logging of financial payloads; treat price-source request logs as needing the same care as user financial data logs |
| Telegram bot linking (associating a Telegram chat ID with a user account) without a verification step | A malicious actor could potentially link their Telegram chat to another user's account if the linking flow trusts a guessable identifier | Use a one-time verification code/deep-link token flow to bind a Telegram chat ID to an account, never trust a self-reported chat ID directly |

## UX Pitfalls

| Pitfall | User Impact | Better Approach |
|---------|-------------|------------------|
| Showing a stale asset price as if it were live, with no "last updated" indicator | User makes a financial judgment (e.g., "should I sell gold now") based on data that's actually hours/days old | Always surface `last_updated`/staleness explicitly next to any live-priced asset value, with a visibly different treatment (muted color, "stale" badge) when past a freshness threshold |
| Reminders (bill/installment/cheque due) firing at a time or date shifted by a timezone/calendar bug | User misses a payment or gets an early false alarm, undermining trust in the reminder system specifically for cheques where being late has real financial/legal consequences | Anchor all due-date and reminder-timing logic explicitly to the user's real calendar day (Asia/Tehran, Jalali-aware), tested across leap-year and month-boundary cases |
| Loss-framed gamification notifications ("You're about to lose your streak!") pushing engagement rather than financial value | Feels manipulative/patronizing in a tool meant to reduce financial anxiety, especially for a solo user | Keep gamification notifications informational and opt-out-able; never use urgency/loss framing borrowed from consumer engagement apps |
| Mixed English content (bank names, tickers) rendering with broken bidi ordering inside Persian sentences | Looks unpolished/untrustworthy in a finance app where trust in data accuracy is the core value proposition | Bidi-isolate mixed-language fragments; test with real Iranian bank names and English asset tickers specifically, not lorem-ipsum content |
| Prediction feature presenting a rolling-average number with unwarranted confidence/precision | User over-trusts an early-stage, low-history prediction as if it were a considered forecast | Clearly label predictions as estimates, show confidence/data-basis (e.g., "based on your last 3 months"), and communicate the path toward better predictions rather than implying finality |

## "Looks Done But Isn't" Checklist

- [ ] **Multi-currency conversion:** Often missing per-transaction rate snapshotting — verify historical reports don't change value when re-viewed after new exchange rates are ingested.
- [ ] **Jalali calendar support:** Often missing leap-year (Esfand 29/30) and Nowruz year-boundary round-trip test coverage — verify by testing date input/storage/display across several real leap and non-leap Jalali years.
- [ ] **Asset price refresh:** Often missing graceful degradation — verify by manually killing/blocking one price source and confirming other asset types still refresh and the UI shows "stale" rather than an error or blank value.
- [ ] **Multi-tenant isolation:** Often missing admin-panel and Celery-task-level scoping even when API views are correctly filtered — verify by creating a second test user and checking admin list views and a queued Celery task's DB access, not just the REST API.
- [ ] **RTL support:** Often only visually checked on the dashboard/homepage — verify by testing every form (including validation error messages), every icon, and any screen with mixed English/Persian content (bank names, tickers).
- [ ] **Docker Compose "it works":** Often only tested via warm restart — verify with a fully cold `docker compose down -v && docker compose up` on a clean checkout, including object storage bucket bootstrap.
- [ ] **Celery periodic tasks:** Often missing idempotency — verify by manually re-triggering the same price-fetch task twice in a row and confirming no duplicate rows and no double-counted balances.
- [ ] **Gamification streaks:** Often missing an "off switch" — verify a user can disable streak/badge UI without losing the underlying budget/goal data it's derived from.

## Recovery Strategies

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|-----------------|
| Float-based money fields already in production with real data | HIGH | Migrate columns to `DecimalField`, audit and reprocess all historical rows for precision drift, add regression tests before allowing new writes; expect to find and manually reconcile some already-corrupted balances |
| Mutable exchange-rate references already used in shipped historical reports | MEDIUM-HIGH | Backfill snapshot rates onto historical transactions/valuations if source rate history is still recoverable (may not be, if only "current rate" was ever stored) — if unrecoverable, clearly flag historical reports predating the fix as approximate |
| Jalali dates stored directly in DB instead of Gregorian | MEDIUM | Write a one-time migration converting stored Jalali values to Gregorian via the conversion library, manually verify leap-year edge cases in the affected date range before/after migration |
| Missing user-scoping discovered after a second user exists | HIGH if data already leaked, LOW-MEDIUM if caught before | Audit every queryset/admin/Celery task touching user-owned models, add the base scoped-manager pattern retroactively, and if data did leak, directly notify affected users per standard incident-response practice |
| Monolithic multi-source price-fetch task already causing cross-source blocking | LOW-MEDIUM | Refactor into per-source Celery tasks behind a shared source-adapter interface; can be done incrementally, one source at a time, without a data migration |
| Loss-framed/patronizing gamification copy already shipped and disliked | LOW | Primarily a copy/design change — rewrite notification/badge copy and remove urgency styling; low technical cost, mainly a product-tone decision |

## Pitfall-to-Phase Mapping

| Pitfall | Prevention Phase | Verification |
|---------|-------------------|---------------|
| Float vs. Decimal for money | Foundation/data-model phase | Code review rule + a lint/CI check flagging any `FloatField` in money-adjacent apps; unit test asserting no float ever reaches a money calculation |
| Mutable exchange-rate references | Foundation/data-model phase (schema) + Asset-pricing phase (write path) | Test that re-viewing a historical report after new rates are ingested produces identical figures |
| Timezone/calendar due-date bugs | Foundation/data-model phase (field types) + Jalali calendar-support phase (conversion) | Leap-year and month-boundary round-trip tests; a due-date reminder integration test across a DST-irrelevant but Jalali-leap-relevant date range |
| Jalali/Gregorian dual-calendar bugs | Dedicated Jalali calendar-support phase, early | Round-trip conversion tests for every user-facing date input; audit for `isinstance(..., datetime.datetime)` on Jalali-capable code paths |
| Asset-price scraping fragility | Asset-pricing/integration phase | Chaos test: disable one source, confirm others still refresh and UI shows staleness, not an error |
| Celery task idempotency/retry storms | Asset-pricing/integration phase (task design) + background-jobs/infra phase (Beat health check) | Re-run the same fetch task twice manually, confirm no duplicate writes; confirm backoff/jitter config present on every external-call task |
| Multi-tenant data leaks | Foundation/auth phase, revisited before onboarding a second real user | Two-user integration test suite covering API, admin, and Celery task DB access for every user-owned model |
| RTL/i18n breakage | i18n/RTL phase, but CSS convention set from first component | Visual/manual pass across every form (not just dashboard) in both locales; grep for physical CSS properties |
| Docker Compose dev/prod divergence | Infrastructure/Compose foundation phase, revisited in deployment-hardening phase | Cold-start test (`down -v && up`) on a clean checkout as a required CI or pre-release step |
| Gamification backfiring | Gamification phase, scheduled after core tracking is solid | Product/tone review of all streak/badge copy against a "no loss-framing, no shame language" checklist before release |

## Sources

- [Django Tip: Use DecimalField for money — DEV Community](https://dev.to/koladev/django-tip-use-decimalfield-for-money-3f63)
- [Using a FloatField for currencies — Django antipatterns](https://www.django-antipatterns.com/antipattern/using-a-floatfield-for-currencies.html)
- [Decimals in python, Django and your DB — Tiny struggles](https://www.tinystruggles.com/posts/django_decimals/)
- [django-money Issue #522 — inconsistent decimal_places](https://github.com/django-money/django-money/issues/522)
- [django-jalali Issue #109 — default=datetime.now() results in gregorian date](https://github.com/slashmili/django-jalali/issues/109)
- [django-jalali-date — GitHub](https://github.com/a-roomana/django-jalali-date)
- [django-jalali Issue #92 — Fixture does not work for jdatetime field](https://github.com/slashmili/django-jalali/issues/92)
- [TGJU API — GitHub (BlackIQ/tgju-api)](https://github.com/BlackIQ/tgju-api)
- [tgju_api — Python scraper for tgju.org](https://github.com/amirh0ss3in/tgju_api)
- [TSE-Scraper — GitHub](https://github.com/ironcladgeek/TSE-Scraper)
- [tse-client — GitHub (m-ahmadi/tse-client, notes on 403 retry and rate limiting)](https://github.com/m-ahmadi/tse-client)
- [tsetmc-api — PyPI](https://pypi.org/project/tsetmc-api/)
- [Celery Task Resilience: Advanced Strategies for Reliable Workflows — GitGuardian](https://blog.gitguardian.com/celery-tasks-retries-errors/)
- [Advanced Celery: mastering idempotency, retries & error handling — Vinta Software](https://www.vintasoftware.com/blog/celery-wild-tips-and-tricks-run-async-tasks-real-world)
- [Celery chord: run body with partial results — GitHub Discussion #9895](https://github.com/celery/celery/discussions/9895)
- [Celery Chord & Group: Parallel Tasks with Error Handling in Django — Appliku](https://appliku.com/post/celery-groups-and-chords/)
- [Multi-Tenant SaaS with Django: The Three Isolation Strategies — Medium](https://medium.com/@mmoznu/multi-tenant-saas-with-django-the-three-isolation-strategies-and-how-to-pick-the-right-one-11baa44740b9)
- [django-scopes — GitHub](https://github.com/raphaelm/django-scopes)
- [Multi-Tenancy in Django — Viget](https://www.viget.com/articles/multi-tenancy-in-django)
- [Why PostgreSQL Row-Level Security Is the Right Approach to Django Multitenancy — DEV Community](https://dev.to/dvoraj75/why-postgresql-row-level-security-is-the-right-approach-to-django-multitenancy-3e1m)
- [Right-to-Left (RTL) Support: A Practical CSS and React Implementation Guide](https://better-i18n.com/en/blog/rtl-support-css-react-guide/)
- [Right to Left (RTL) in React: The Developer's Guide — LeanCode](https://leancode.co/blog/right-to-left-in-react)
- [Stop fixing Numbers - RTL in a web platform — DEV Community](https://dev.to/pffigueiredo/stop-fixing-numbers-rtl-in-a-web-platform-6-6-29ne)
- [Introduction to bidirectional languages on your website — /dev/solita](https://dev.solita.fi/2025/05/16/Introduction_to_bidirectional-languages-in-your-website.html)
- [How to Set Up a Django + PostgreSQL + Redis Stack with Docker Compose — OneUptime](https://oneuptime.com/blog/post/2026-02-08-how-to-set-up-a-django-postgresql-redis-stack-with-docker-compose/view)
- [Self-Hosted S3-Compatible Object Storage: MinIO vs SeaweedFS vs Garage 2026 — Pi Stack](https://www.pistack.xyz/posts/2026-05-03-self-hosted-s3-object-storage-minio-seaweedfs-garage-guide/)
- [SeaweedFS doesn't seem production ready — getsentry/self-hosted Issue #4071](https://github.com/getsentry/self-hosted/issues/4071)
- [#1215 - How setup S3 access with docker compose? — Deuxfleurs/garage](https://git.deuxfleurs.fr/Deuxfleurs/garage/issues/1215)
- [How to Scale a Ledger, Part V: Immutability and Double-Entry — Modern Treasury](https://www.moderntreasury.com/journal/how-to-scale-a-ledger-part-v)
- [Foreign currency revaluation for General ledger — Microsoft Learn](https://learn.microsoft.com/en-us/dynamics365/finance/general-ledger/foreign-currency-revaluation-general-ledger)
- [Productivity App Gamification That Doesn't Backfire — Trophy](https://trophy.so/blog/productivity-app-gamification-doesnt-backfire)
- [Gamification Gone Wrong: When Streaks and Badges Become the Point — NerdSip](https://nerdsip.com/blog/gamification-gone-wrong-when-streaks-become-the-point)
- [Gamification in fintech: Financial literacy or just engagement? — 11:FS](https://www.11fs.com/article/gamification-in-fintech-financial-literacy-or-just-engagement)

**Confidence caveats:**
- Iranian data-source ToS/legal risk (Pitfall 5) is flagged LOW confidence specifically on the legal question — sourcing found evidence of widespread community scraping and documented rate-limiting/403 behavior, but no authoritative ToS text was reviewed; treat as an open item for direct verification against tgju.org's and TSETMC's actual terms before relying on scraping beyond personal/single-user use.
- Gamification pitfalls (Pitfall 10) are MEDIUM confidence — grounded in general fintech/consumer-app gamification critique, not a study specific to Iranian personal-finance apps or this exact single-user context; recommendations are reasoned extrapolation, flagged as such.

---
*Pitfalls research for: bilingual Persian/English personal finance tracker (Django/React/PostgreSQL/Redis/Celery/S3-compatible storage, Docker Compose, Iranian finance domain)*
*Researched: 2026-07-10*
