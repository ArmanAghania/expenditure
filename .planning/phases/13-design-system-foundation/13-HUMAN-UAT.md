---
status: partial
phase: 13-design-system-foundation
source: [13-VERIFICATION.md]
started: 2026-07-19
updated: 2026-07-19
---

## Current Test

[awaiting human testing]

## Tests

### 1. OPS-01 — live Telegram bot-token rotation (SECURITY, operator action)
expected: The leaked bot token is revoked and dead; a freshly-issued token is live in every deployment env store; Celery worker + beat run on the new token; existing linked chats still receive messages. The code seal (single interpolation site, httpx/httpcore→WARNING log pin, value-less `.env.example`) is already in place and 81 notifications tests pass — only the live rotation is operator-only.
steps:
  1. @BotFather → `/revoke` (or `/token`) → copy the NEW token (this invalidates the leaked one). `TELEGRAM_BOT_USERNAME` is unchanged.
  2. Set the NEW `TELEGRAM_BOT_TOKEN` in EVERY deployment env store (server `.env`, docker-compose env, secrets manager/CI). Never commit it.
  3. Restart BOTH `celery-worker` AND `celery-beat` (each reads settings once at boot). Restart any web process that builds `telegram_client()`.
  4. Verify old token dead: `curl -s "https://api.telegram.org/bot<OLD_TOKEN>/getMe"` → expect `{"ok":false,"error_code":401}`.
  5. Verify new token live: `curl -s "https://api.telegram.org/bot<NEW_TOKEN>/getMe"` → expect `{"ok":true,...}`.
  6. Confirm an existing linked chat still receives a message (chat IDs survive rotation).
  7. Confirm no fresh leak: `docker compose logs celery-worker | grep -i "api.telegram.org/bot"` → expect no live-token lines. Purge/rotate historical logs containing the leaked token.
result: [pending]

### 2. UITH-03/UITH-02 — `/dev/almanac` real-browser visual pass (EN + FA/RTL)
expected: The almanac foundation renders correctly in a real browser — jsdom cannot render fonts or perceive motion, so this is the phase's real visual proof.
steps:
  1. `docker compose exec frontend npm run dev` → open `http://localhost:<devport>/dev/almanac`.
  2. Palette: swatches match the locked hexes (ink #0C1330 ground, panel #111A3D surfaces, gold #E3C06A, garnet #D06D63, turq #48C4B0, grow #C9D18A); surfaces read flat with a gold `leaf` hairline (not heavy Material shadows).
  3. Faces: headings in Playfair Display (serif); figures in JetBrains Mono; `1 -> 2 != 3 >= 4` renders as literal characters — no fused ligature glyph (ligatures off).
  4. RTL + Persian tabular: toggle to FA — the gallery mirrors correctly; EN/FA figure columns render tabular + column-aligned with Vazirmatn Persian digits (no Latin-serif fallback on Persian text); the `0123456789 / ۰۱۲۳۴۵۶۷۸۹` sample confirms both digit runs.
  5. Motion: hit Replay — hero figure counts up ~1.4s (smooth power2.out, never overshoots the true figure); the underline draws from the logical start (mirrors under RTL); rows stagger-fade in order.
  6. Reduced motion: flip the "Reduced motion (final-state)" switch (or set OS `prefers-reduced-motion: reduce`) and Replay — every helper snaps to final state, no animation; the same information is visible statically; the hero's true `formatMoney` Decimal figure is correct regardless of animation.
  7. Record the confirmed faces + OFL licenses (Playfair Display / JetBrains Mono, both OFL) in execution notes (UIQA-01 re-verifies at milestone end).
result: [pending]

## Summary

total: 2
passed: 0
issues: 0
pending: 2
skipped: 0
blocked: 0

## Gaps
