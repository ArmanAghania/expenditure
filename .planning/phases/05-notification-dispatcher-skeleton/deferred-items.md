# Deferred Items — Phase 5

Out-of-scope discoveries logged during execution (not fixed in-plan; not caused by the current plan's changes).

## From 05-09 (live three-channel E2E)

### httpx INFO logging emits the full Telegram bot token in request URLs
- **Observed during:** 05-09 Task 1/3/4 live pass, in `celery-worker` container logs.
- **Detail:** The `httpx` client (used by the poller and dispatcher, wired in 05-03/05-05) logs every request at INFO, e.g. `HTTP Request: GET https://api.telegram.org/bot<TOKEN>/getUpdates ... "HTTP/1.1 200 OK"` and `POST https://api.telegram.org/bot<TOKEN>/sendMessage`. The full bot token appears in the container log stream on every ~30s poll and every send.
- **Why out of scope here:** Pre-existing behavior of the httpx library's default logger, present since the poller/dispatcher were built (05-05). Not introduced by 05-09 (a live-verification plan with no source changes). Fixing it touches global logging configuration (e.g. raising `httpx`/`httpcore` logger level to WARNING, or redacting the URL), which is an app-wide change beyond this plan's scope.
- **Relation to threat register:** Narrows T-05-17 ("token in logs" — 05-05 claimed mitigated for *application* logging, which is true: the app code logs only exception types/error codes). The library-level request logging is the residual gap.
- **Recommended fix (future):** Set `logging.getLogger("httpx").setLevel(logging.WARNING)` (and/or `httpcore`) in Django logging config, or route Telegram calls through a client wrapper that scrubs the token from any logged URL. All SUMMARY/log quotes in 05-09 were redacted (`bot<REDACTED>`) per plan threat T-05-26.
