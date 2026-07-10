# Feature Research

**Domain:** Personal finance / expense tracking (bilingual Persian/English, Iranian financial context)
**Researched:** 2026-07-10
**Confidence:** MEDIUM-HIGH (table stakes verified against multiple shipped products; Iranian-specific items verified against regulatory/industry sources; gamification and goal-UX claims are MEDIUM — vendor blogs and app-store descriptions, not academic studies)

## Feature Landscape

### Table Stakes (Users Expect These)

Features users assume exist in any serious personal finance tool. Missing these makes the product feel broken, regardless of how good the differentiators are.

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| Multiple accounts with per-account balance | Firefly III, YNAB, Actual all model checking/savings/cash/credit/loan as distinct account types with independent balances; a single global balance is considered a toy, not a finance app | LOW-MEDIUM | Model as `AssetAccount` (money you own) distinct from `ExpenseAccount`/`RevenueAccount` (categorization endpoints) if following Firefly III's double-entry-inspired pattern — even a simpler ledger benefits from this separation later |
| Transfers between own accounts (not income/expense) | Moving money bank→cash must not double-count as spend and income; every mature tool (Firefly III, YNAB, Actual) has a dedicated "transfer" transaction type | MEDIUM | Must be excluded from category-spend and income totals, but included in net-worth reconciliation. Easy to get wrong if bolted on after transactions ship — build the three transaction types (withdrawal/deposit/transfer) together |
| Categories (hierarchical or flat) with spend-by-category reporting | Every app in this space (YNAB, Actual, Firefly III, Mint, all the Iranian apps found: Neou, Hello, Poolaki) leads with "see where your money goes by category" | LOW | Flat categories are sufficient for v1; sub-categories are a common v1.x add, not a v1 blocker |
| Net worth across accounts + assets, in one currency | Firefly III explicitly surfaces "net worth across multiple currencies with real-time conversion" as a headline report; users expect one number, not N currency silos | MEDIUM | Requires the default-currency conversion the project already scopes; must decide display-time conversion (recompute on read using latest rate) vs. stored historical conversion for trend charts — recommend display-time for current net worth, stored snapshot for historical net-worth trend line |
| Recurring bills / installments with due-date awareness | Firefly III has "bill management with automatic detection and forecasting"; virtually every bill-reminder app (TimelyBills, Bills Monitor, Pay Alert) centers on due-date-driven organization (Upcoming/Overdue/Paid) | MEDIUM | Project already scopes this; the standard pattern is: define a recurring template (amount, cadence, next due date) → system generates/expects a matching transaction each period → flags as paid/unpaid/overdue |
| Multi-channel due-date reminders | Bill apps commonly offer configurable lead time ("5/3/1 days before, on due date, daily after") across in-app + push/email; project's in-app+email+Telegram matches this pattern | LOW-MEDIUM | Recommend configurable lead time per reminder type rather than a single hardcoded offset — cheap to add now, annoying to retrofit |
| Manual transaction entry with category + account + date | This is the floor for every product researched; even bank-synced apps (Mint) let users manually adjust | LOW | Already scoped in the project as v1 |
| Multi-currency support at the account/asset level | Firefly III, YNAB-adjacent tools, and every Iranian personal-finance app surveyed treat currency as a first-class field because IRR/USD/EUR/gold coexistence is normal for the target user, not an edge case | MEDIUM | Project scopes a single "default currency for aggregates" — table stakes is: each account/asset has its own currency, and only aggregate views convert. Do not force all accounts into one currency at entry time |
| Data export/backup (CSV or similar) | Every serious personal-finance tool (Firefly III, Actual, YNAB) treats "get my data out" as baseline trust-building, especially for financially sensitive self-hosted tools | LOW | Not explicitly in project scope — flag as a near-term v1.x add; self-hosted users in particular expect this |
| Search/filter transactions by date range, account, category, amount | Baseline expectation once transaction volume exceeds ~50 rows | LOW | Standard table/list UI feature, not a distinct "feature" so much as UI table stakes |

### Iranian-Specific Table Stakes

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| Cheque status lifecycle tracking (issued + received) | Post-dated cheques (چک) are a normal instrument for salary, rent, and B2B payment in Iran; every Iranian bookkeeping tool surveyed (Parmis, Hello, Poolaki) and general-purpose tools like TallyPrime model this explicitly | MEDIUM | See dedicated section below for the standard status model |
| Jalali calendar as default for Persian locale, with Gregorian toggle | Confirmed as a hard requirement already; every Iranian finance app assumes Jalali-first date entry and display | MEDIUM-HIGH | Store all dates as absolute (Gregorian/ISO) in the DB; convert for display only. This is a well-known correctness trap — see PITFALLS.md |
| Gold and foreign-currency holdings as asset types with reference pricing | tgju.org-style gold/currency references are the de facto standard Iranians check daily; every Iranian personal-finance app in this space includes gold/currency tracking as a core (not bonus) feature | HIGH (data sourcing) | Feature itself (asset type + holdings) is table stakes; the pricing feed reliability is the actual risk — flagged in project Context already |
| Iran stock market (بورس/TSE) holdings tracking | Common in Iranian personal-finance and portfolio apps as a distinct asset class from crypto/gold/currency | HIGH (data sourcing) | Same as above — modeling is straightforward, live data is the hard part (research separately in STACK/architecture research) |

### Differentiators (Competitive Advantage)

Not required for v1 credibility, but where this product could meaningfully stand out — or are worth flagging now so the data model doesn't foreclose them later.

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| Unified view across cheques + installments + accounts + assets in one currency | This is the actual differentiator per the project's Core Value ("single, trustworthy picture") — no mainstream Western tool (YNAB, Actual, Firefly III) models cheques at all, and Iranian apps found in research tend to silo cheques/installments from asset tracking rather than unifying them into one net-worth/cashflow view | MEDIUM (mostly integration, not new primitives) | This is less a "new feature" and more the payoff of doing the table-stakes features well and cross-linking them (e.g., a pending outgoing cheque should show as a near-term balance reduction on the linked account) |
| Gamified streaks tied to real financial actions (not vanity opens) | Industry data (fintech gamification write-ups, not peer-reviewed) reports daily-streak features driving up to 48% engagement lift and ~20-22% higher savings/budget adherence when tied to meaningful actions (deposits, staying under budget) rather than app opens | LOW-MEDIUM | Already scoped; see dedicated gamification section below for what to keep vs. avoid |
| Goal progress auto-derived from linked account/asset balance with projected completion date | Apps like Monarch Money, PocketGuard, and BMO auto-update goal progress from the actual linked balance and can project "will reach goal by X" from contribution rate, rather than requiring manual "I saved $50" logging (Goodbudget-style) | MEDIUM | Already scoped as linked-to-accounts; the differentiator is adding a projected-completion-date based on recent contribution velocity, which the project doesn't explicitly ask for but is a natural extension of "next month spend prediction" infrastructure |
| Rule-based auto-categorization (deterministic rules, not ML) | Firefly III's rule engine (trigger → action: set category/budget/tag on matching description/amount) gives users automation without opaque ML — fits a manual-entry-first philosophy better than statistical auto-categorization | MEDIUM | Recommended as v1.x, not v1 — needs real transaction volume/history to be worth building, and the project's philosophy (manual entry, no auto-import) suggests deferring any classification automation until the core manual flow is solid |
| Envelope / zero-based budgeting mode (YNAB/Actual-style: allocate income to categories monthly) | YNAB and Actual Budget's core differentiator versus simpler expense trackers; strong US/EU personal-finance audience expects it | HIGH | Not requested by the project (project asks for category spend tracking + prediction, not envelope allocation) — flag as a clear v2 candidate if user demand emerges, but do not build speculatively; it changes the transaction/budget data model substantially |
| Shared/family budgets or goals (multi-participant visibility into the same accounts/goals) | Qapital's "Joint Goals" and YNAB's household sharing are common differentiators once a tool has multiple real users | HIGH | Project is explicitly building multi-tenant architecture "for many users eventually" but each user's data is scoped to themselves for v1 — shared visibility across users is a distinct feature (permissions, not just multi-tenancy) and should stay v2+ |
| Playful visual metaphor for engagement (Fortune City-style "build a city from your spending") | Fortune City (award-winning in several Asian markets) shows a lightweight game layer can meaningfully increase logging consistency for expense trackers specifically | LOW-MEDIUM (as a lightweight badge/level visual, not a full game) | Full city-builder mechanics are overkill for a personal, single-user-first tool — but the underlying insight (turn logging into visible, cumulative progress rather than just a badge icon) is worth applying to the gamification layer already scoped |

### Anti-Features (Commonly Requested, Often Problematic)

Features that look appealing but create disproportionate complexity, fragility, or scope creep for this project specifically.

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|------------------|-------------|
| Bank statement/SMS auto-import | "Stop typing everything manually" | Already correctly out of scope per project — Iranian bank SMS formats are numerous, inconsistent, and change without notice; building a parser is a maintenance sinkhole, not a one-time feature | Ship manual entry well first (fast entry UX, keyboard shortcuts, recent-payee/category suggestions); revisit only if manual entry proves to be the actual retention blocker |
| Receipt OCR / line-item extraction | "Just photograph the receipt" | Research confirms OCR accuracy on real-world (crumpled, poorly printed, non-Latin-script) receipts is unreliable in general, and Persian-script/Iranian receipt formats are not a target for mainstream OCR vendors at all — this would likely require custom model training, not an off-the-shelf API call | The project already scopes receipt/document image upload for reference (attached to a transaction/cheque) — that alone (store the image, don't parse it) delivers most of the practical value at near-zero complexity |
| ML-based auto-categorization of transactions | "Learn my habits and categorize for me" | Needs meaningful transaction volume to be accurate, is opaque/hard to debug when wrong, and conflicts with a manual-entry-first, single-user-at-launch product where there isn't yet a training corpus | Deterministic rule engine (Firefly III-style: "if description contains X, set category Y") — transparent, debuggable, useful even with minimal data, and can be built later without disrupting the data model |
| Full envelope/zero-based budgeting engine in v1 | "Real budgeting apps do zero-based budgeting" | Not requested in project scope; changes the transaction and budget data model substantially (money must be "assigned" before spending, category balances roll over between months) — building this speculatively risks a rewrite if it turns out the user actually wants simpler category-spend + prediction (which is what's scoped) | Ship the scoped category-spend-tracking + next-month-prediction model; treat full envelope budgeting as an explicit, separately-scoped v2 feature if requested later |
| Real-time/streaming price updates for gold/crypto/TSE | "Prices should update live like a trading app" | This is a personal finance tracker, not a trading terminal — real-time streaming pricing adds infrastructure complexity (websockets, rate limits, cost) with no meaningful user benefit for someone checking net worth periodically | Periodic refresh via Celery beat (e.g., hourly/daily) with a visible "as of" timestamp and graceful stale-price fallback, exactly as the project already scopes |
| In-app bill payment / money movement | "Let me actually pay the bill from here" | This is a tracking tool, not a payments product — actually moving money requires banking-grade compliance, security, and Iranian payment-gateway integration entirely outside this project's scope | Track due dates and amounts; let the user pay through their bank/app of choice and mark it paid here |
| Competitive/social leaderboards for gamification | "Streaks are more fun if you can compare with friends" | Project is single-user-first; a leaderboard implies visibility into other users' financial data, which conflicts with the personal/private nature of the product and would need a whole social-permissions layer to do safely | Keep gamification self-referential (streaks/badges against your own history), which is also what the research shows actually drives retention (real personal financial actions), not social comparison |
| Native mobile apps | "Users expect an app, not a website" | Already correctly out of scope — responsive web covers the actual v1 need; native apps are a distinct engineering investment (build pipelines, app store review, push notification infra) not justified pre-validation | Responsive web app; revisit if usage patterns show strong mobile-only demand |

## Feature Dependencies

```
Accounts (multi-account balances)
    └──requires──> Auth/multi-tenant data model
    └──enables──>  Transactions (income/expense/transfer)
                       └──enables──> Categories + spend-by-category reporting
                                         └──enables──> Next-month spend prediction
                       └──enables──> Net worth aggregation (with Assets)
    └──enables──>  Goals (linked to accounts/assets)
    └──relates-to──> Cheques (optionally linked to the account they'll draw from/deposit to)

Recurring bills/installments (templates)
    └──enables──> Reminders (in-app/email/Telegram)
    └──enables──> Next-month spend prediction (recurring items reduce prediction uncertainty)

Cheques (issued/received)
    └──enables──> Reminders (due-date-based, same mechanism as bills)
    └──relates-to──> Accounts (pending cheques affect "available" vs. "book" balance)

Assets (gold/currency/crypto/TSE/manual)
    └──requires──> Default currency setting (for aggregate net worth)
    └──requires──> Price-feed integration (Celery jobs) for live-priced assets
    └──enables──> Net worth aggregation
    └──enables──> Goals (when a goal is linked to an asset rather than an account)

Gamification (streaks/badges/points)
    └──requires──> Transactions (logging events to count)
    └──requires──> Categories + budgets (for "stayed under budget" badges)
    └──requires──> Goals (for "hit your goal" badges)
    └──enhances──> Transactions, Goals (adds a feedback layer, doesn't gate them)

Bilingual/RTL/Jalali support
    └──cross-cutting──> affects Accounts, Transactions, Cheques, Goals, Reminders (all date/number/text display)

Default currency setting
    └──requires──> Multi-currency accounts/assets to exist
    └──enables──> Net worth aggregation, spend prediction across currencies
```

### Dependency Notes

- **Gamification requires Transactions, Categories/budgets, and Goals to already exist:** streaks and badges are a feedback layer on real financial actions — building gamification before the underlying actions exist produces meaningless rewards (the exact anti-pattern the gamification research flags: "badges for opening the app" vs. badges tied to real events). This strongly suggests gamification should be a late-phase feature in the roadmap, not an early one.
- **Bilingual/RTL/Jalali is cross-cutting, not sequential, but should be built into the foundation, not retrofitted:** every other feature (transactions, cheques, reminders, goals) displays dates and currency-formatted numbers. Retrofitting locale-awareness after the data model and UI components exist is a known source of rewrites (store dates as absolute/ISO, never as display-formatted strings).
- **Cheques and Recurring bills/installments share the reminder mechanism but are otherwise independent features:** both need a due-date + multi-channel notification system; building that notification infrastructure once and reusing it for both avoids duplicated reminder logic.
- **Net worth aggregation requires both Accounts and Assets, plus the default-currency setting:** cannot be meaningfully built until multi-currency conversion exists, since the target user's net worth spans IRR accounts, USD/gold holdings, and possibly crypto/TSE.
- **Goals require Accounts/Assets to exist first (their linkage target), and benefit from (but don't strictly require) the prediction infrastructure** for a "projected completion date" enhancement — this is a natural v1.x add once both goals and prediction ship.

## MVP Definition

Per PROJECT.md, this milestone's scope is not a traditional "cut for validation" MVP — the user has already specified the full v1 feature set as Active requirements, based on genuine personal need (this is a real, immediately-needed tool, not a market-validation experiment). The distinction below is about internal build sequencing and what to explicitly defer, not what to cut from the promised v1.

### Launch With (v1 — as scoped in PROJECT.md)

- [ ] Auth + multi-tenant data model — foundation everything else depends on
- [ ] Multiple accounts with per-account balances — foundation for transactions, goals, net worth
- [ ] Manual transactions (income/expense) against an account, with categories — the core daily-use loop
- [ ] Spend-by-category reporting (per account and overall) — the immediate payoff of logging transactions
- [ ] Income sources tracking — same primitive as transactions, scoped separately per project
- [ ] Recurring expenses/installments with due dates — required before reminders and prediction are meaningful
- [ ] Multi-channel reminders (in-app/email/Telegram) — depends on recurring bills + cheques existing
- [ ] Next-month spend prediction (simple rolling average/trend) — depends on transaction history + recurring items
- [ ] Cheques issued/received with status tracking — Iranian-context table stakes, independent subsystem
- [ ] Asset tracking (gold/currency/crypto/TSE + manual) with default-currency conversion — required for net worth
- [ ] Goals linked to accounts/assets — depends on accounts/assets existing
- [ ] Gamification (streaks, budget-discipline badges, engagement badges) — last, since it depends on transactions/budgets/goals already working
- [ ] Bilingual (fa/en) + RTL + Jalali/Gregorian toggle — cross-cutting, build into foundation early
- [ ] Receipt/document image upload (storage only, no OCR) — low complexity, high trust value
- [ ] Docker Compose full stack — infrastructure foundation

### Add After Validation (v1.x)

- [ ] Data export (CSV) — not explicitly scoped but expected baseline trust feature for a self-hosted finance tool; cheap to add once transactions exist
- [ ] Sub-categories / category hierarchy — natural refinement once flat categories are in daily use
- [ ] Rule-based (non-ML) auto-categorization suggestions — worth building once there's enough transaction history for rules to be useful
- [ ] Goal projected-completion-date (derived from contribution velocity) — natural extension of the prediction infrastructure once both goals and prediction exist
- [ ] Configurable reminder lead-time (not just a single fixed offset) — cheap enhancement to the reminder system once it's shipped

### Future Consideration (v2+)

- [ ] Envelope/zero-based budgeting mode — defer until/unless explicitly requested; changes the budget data model substantially and isn't in current scope
- [ ] Shared/family budgets or goals (multi-user visibility into shared data) — defer until there's an actual second user; requires a permissions layer beyond multi-tenancy
- [ ] Receipt OCR / auto line-item extraction — defer indefinitely for Persian-script receipts specifically; low accuracy, high build cost, and image storage alone already covers most of the practical value
- [ ] Bank statement/SMS auto-import — already explicitly out of scope; revisit only if manual entry proves to be the real retention blocker after v1 ships
- [ ] Social/competitive gamification (leaderboards, friend comparisons) — conflicts with single-user-first, private-by-default product philosophy

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| Accounts + transactions + categories | HIGH | MEDIUM | P1 |
| Cheque tracking (issued/received) | HIGH | MEDIUM | P1 |
| Recurring bills/installments + reminders | HIGH | MEDIUM | P1 |
| Asset tracking with live pricing | HIGH | HIGH (data sourcing risk) | P1 |
| Bilingual/RTL/Jalali | HIGH | MEDIUM-HIGH | P1 |
| Next-month spend prediction (simple) | MEDIUM-HIGH | MEDIUM | P1 |
| Goals linked to accounts/assets | MEDIUM-HIGH | MEDIUM | P1 |
| Gamification (streaks/badges) | MEDIUM | LOW-MEDIUM | P1 (late in sequence) |
| Receipt/document image upload (no OCR) | MEDIUM | LOW | P1 |
| CSV export | MEDIUM | LOW | P2 |
| Rule-based auto-categorization | MEDIUM | MEDIUM | P2 |
| Goal projected-completion date | LOW-MEDIUM | LOW | P2 |
| Envelope/zero-based budgeting | LOW (not requested) | HIGH | P3 |
| Shared/family budgets | LOW (single-user-first) | HIGH | P3 |
| Receipt OCR | LOW (accuracy risk) | HIGH | P3 |

**Priority key:**
- P1: Must have for launch (this milestone's v1, per PROJECT.md scope)
- P2: Should have, add once v1 is stable and in daily use
- P3: Nice to have, defer until explicit demand or a second real user exists

## Cheque Tracking: Standard Lifecycle Model

Iranian cheques operate under the Central Bank's "SAYAD" unified cheque issuance system (سامانه صیاد), and general-purpose tools (TallyPrime's post-dated cheque module, Iranian personal-finance apps like Parmis/Hello/Poolaki) converge on a similar field set, adapted here for a personal (not accounting-firm) tool:

**Standard fields per cheque:**
- Direction: issued (پرداختنی) or received (دریافتنی)
- Counterparty (payee for issued, payer for received)
- Amount
- Cheque/SAYAD identification number (16-digit SAYAD ID is standard on modern Iranian cheques, used for the Central Bank's own status inquiry service)
- Issue date and due/maturity date (سررسید) — due date drives reminders
- Linked account (which account it will draw from / deposit to, if applicable)
- Status (see lifecycle below)
- Optional note / linked document image (project already scopes receipt/document upload — applies naturally here)

**Standard status lifecycle** (synthesized from TallyPrime's pending/unlinked/regularized model plus how Iranian check-register tools describe real-world outcomes — verify against SAYAD's official categories if building a status-inquiry integration later, since TallyPrime's own docs don't cover bounce/cancel and Iranian sources describe those as separate real-world outcomes rather than a single system's status field):
1. **Pending** (در انتظار سررسید) — cheque issued/received, due date not yet reached
2. **Presented/In clearing** (در جریان وصول) — due date reached, submitted for clearing (optional intermediate state; may be skipped for a personal-use tool)
3. **Cashed/Cleared** (وصول شده) — funds settled successfully
4. **Bounced** (برگشت خورده) — insufficient funds or other rejection; Iran's Central Bank formally tracks bounced-cheque history per issuer (color-coded credit rating: white/yellow/orange/brown/red by bounce count) — the personal app doesn't need this rating system, but bounced status should be trackable with a follow-up/reminder to retry or pursue legally
5. **Cancelled/Voided** (ابطال شده) — cheque cancelled before due date (stop payment)
6. Optional: **Transferred/Endorsed** (انتقال داده شده) — cheque passed to a third party instead of cashed directly; likely out of scope for a personal single-user tool but worth noting as a real-world case that won't fit cleanly into the above if a user ever encounters it

**Reminders:** Standard practice (confirmed across bill-reminder apps generally) is configurable lead time before due date (e.g., 3 days, 1 day, day-of), which the project's multi-channel (in-app/email/Telegram) reminder system should reuse — cheques and recurring bills/installments can share one reminder subsystem.

**Confidence:** MEDIUM. The SAYAD system's official status categories are verified via Central Bank sources (cbi.ir) for the bounce-rating/credit-check use case, but no single authoritative source was found describing a canonical "personal cheque tracker status enum" — the lifecycle above is a synthesis across TallyPrime (general accounting software, English-language, verified via official docs) and general Iranian söz sources describing bounced-cheque handling. Recommend validating this specific status enum against 1-2 real Iranian personal-finance app screenshots (Hello, Poolaki, Parmis) during design if higher confidence is needed before building.

## Gamification: What Works vs. What Feels Gimmicky

**What the research supports (MEDIUM confidence — vendor/industry blog sources, not peer-reviewed, but consistent across multiple independent sources):**
- Streaks and badges tied to **real financial actions** (logging a transaction, staying under a category budget, hitting a savings-goal milestone) show measurable engagement lift — one industry source cites up to 48% engagement increase and ~20-22% higher savings/budget adherence for daily-streak mechanics in banking apps specifically.
- The consistent theme across sources: gamification works when mechanics connect to **real product events** (a deposit, a budget milestone) — not when the reward is disconnected from meaningful action (e.g., a badge just for opening the app).
- Fortune City (a dedicated gamified expense tracker, award-winning in several Asian app stores) demonstrates that turning logging into a visible, cumulative, personally-owned artifact (a growing city) rather than just an icon can sustain engagement — the "narrative" quality matters, not just the reward itself. One review (YourStory) notes it "works but leaves users [wanting more depth over time]" — i.e., novelty fades, so pure cosmetic rewards need periodic refresh or deeper mechanics to stay engaging long-term.
- Qapital's approach (rules-based micro-saving + optional joint/shared goals) shows gamification can extend to collaborative structures, but that's a multi-user feature, not applicable to this project's single-user-first v1.

**What to avoid (synthesized from the above, applied to this project's stated scope):**
- Rewarding app opens or superficial engagement (streak resets only on days you actually logged a transaction, not just launched the app)
- Purely cosmetic reward systems disconnected from financial behavior (points that don't map to something like "days under budget" or "goal contributions")
- Social/competitive elements (leaderboards) — already flagged as an anti-feature for this single-user-first, privacy-sensitive product
- Over-investing in a full game layer (Fortune City-style city builder) for a personal tool where the primary user is the same person who requested the feature — a lighter-weight streak counter + badge system tied to real actions (as already scoped: "daily logging streaks, budget-discipline badges/points, general engagement badges") is proportionate; a full game economy would be over-engineering relative to the stated need

**Recommendation for this project:** keep the three scoped mechanics (streaks, budget-discipline badges, engagement badges) tied strictly to real actions already in the data model — a transaction logged, a category that stayed under its recent-average spend, a goal milestone reached — and treat this as a late-phase feature since it depends on transactions/categories/goals already existing and having real history to react to.

## Goal Tracking UX: Linked-Balance vs. Manual Target

Two patterns exist in the wild:

1. **Manual-target pattern** (e.g., Goodbudget-style envelope goals): user manually logs "I saved $50 toward this goal" — progress is a separate ledger from actual account balances, prone to drift from reality.
2. **Linked-balance pattern** (e.g., Monarch Money, PocketGuard, BMO, U.S. Bank's savings-goal tracker): the goal is tied to a real account (or, per this project's scope, an asset too), and progress is automatically derived from that account's actual current balance vs. a target — no separate manual logging required, and progress is always trustworthy because it reflects reality.

**This project has already correctly chosen the linked-balance pattern** ("Goals link to specific accounts/assets rather than abstract targets, so goal progress is derived from real account/asset balances" — PROJECT.md). This matches the stronger pattern found in research: PocketGuard "tracks progress automatically based on the linked account balance," and Monarch Money's Goals feature works the same way.

**UX recommendation informed by research:** display a progress bar (percentage toward target) as the primary visual, consistent with every goal-tracking UI surveyed, and consider (as a v1.x add, not v1) a projected-completion-date derived from recent contribution rate — this is what more advanced tools (Quicken Simplifi, PocketGuard's "notifications when your goal falls behind schedule") add on top of the base progress bar, and it's a natural extension of the prediction infrastructure this project already plans to build for spend forecasting.

## Sources

- [Firefly III — Introduction and features](https://docs.firefly-iii.org/explanation/firefly-iii/about/introduction/) — HIGH confidence, official docs
- [Firefly III — Accounts and Their Types (DeepWiki)](https://deepwiki.com/firefly-iii/firefly-iii/2.1-accounts-and-their-types) — MEDIUM confidence, third-party doc mirror
- [Actual Budget vs. YNAB — official Actual blog](https://actualbudget.org/blog/2024-07-01-actual-vs-ynab/) — HIGH confidence, official source
- [Actual for YNAB users — Sam Wight](https://samw.dev/2024/07/01/actual-for-ynab.html) — MEDIUM confidence, independent technical blog
- [Central Bank of Iran — SAYAD cheque inquiry](https://cbi.ir/EstelamSayad/24090.aspx) and [cbi.ir/EstelamSayad/19689.aspx](https://cbi.ir/EstelamSayad/19689.aspx) — HIGH confidence, official regulator source
- [چرتکه — آموزش استعلام وضعیت چک صیادی](https://www.chortke.app/blog/%D8%A2%D9%85%D9%88%D8%B2%D8%B4-%D9%86%D8%AD%D9%88%D9%87-%D8%A7%D8%B3%D8%AA%D8%B9%D9%84%D8%A7%D9%85-%D9%88%D8%B6%D8%B9%DB%8C%D8%AA-%DA%86%DA%A9-%D8%B5%DB%8C%D8%A7%D8%AF%DB%8C/) — MEDIUM confidence, industry blog citing regulatory rules
- [TallyPrime — Post-Dated Cheque Management](https://help.tallysolutions.com/post-dated-cheque-managment-tally/) — HIGH confidence, official product docs
- [Vertex42 / 101Planners / SpreadsheetDaddy — checkbook/cheque register templates](https://www.vertex42.com/ExcelTemplates/excel-checkbook.html) — MEDIUM confidence, widely-used spreadsheet template conventions
- [Netguru — Fintech Gamification 2025 Guide](https://www.netguru.com/blog/fintech-gamification) — MEDIUM confidence, vendor blog with cited engagement stats
- [11:FS — Gamification in fintech: Financial literacy or just engagement?](https://www.11fs.com/article/gamification-in-fintech-financial-literacy-or-just-engagement) — MEDIUM confidence, independent industry analysis, appropriately skeptical
- [YourStory — Fortune City's game-like approach works but leaves users wanting more](https://yourstory.com/2022/06/app-friday-fortune-city-game-like-approach-personal-finance) — MEDIUM confidence, app review
- [Sparkful / TechAcute — Fortune City feature descriptions](https://sparkful.app/fortune-city) — LOW-MEDIUM confidence, marketing-adjacent app directories
- [Qapital — automated savings and Joint Goals](https://www.strivecloud.io/blog/mobile-app-gamification-fintech) (via StriveCloud gamification survey) — MEDIUM confidence
- [PocketGuard / Monarch Money / BMO / U.S. Bank goal-tracking feature pages](https://help.monarch.com/hc/en-us/articles/15000751305108-Using-Goals) — MEDIUM-HIGH confidence, official product documentation for the linked-balance goal pattern
- [Quicken — Best Goal-Based Budgeting Apps for Savings Account Syncing 2026](https://www.quicken.com/blog/the-best-goal-based-budgeting-apps-for-savings-account-syncing-in-2026/) — MEDIUM confidence, vendor comparison blog
- General search on Iranian personal-finance apps (Parmis, Neou, Hello, Poolaki) — LOW-MEDIUM confidence, app-directory/blog descriptions rather than direct product testing; recommend validating specific cheque-status enum choices against these apps' actual UI during design if higher confidence is needed
- Receipt OCR accuracy limitations — general industry sources (Fylehq, Veryfi, ResearchGate papers on OCR expense tracking) — MEDIUM confidence on the general accuracy-limitation claim; no Persian-script-specific OCR study found (this specific gap is itself a useful finding — Persian receipt OCR is not a mainstream-solved problem)

---
*Feature research for: Personal finance / expense tracking (bilingual Persian/English, Iranian financial context)*
*Researched: 2026-07-10*
