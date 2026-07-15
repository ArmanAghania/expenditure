"""Sync Telegram Bot API client over ``httpx`` (05-RESEARCH.md Pattern 2).

Why a hand-rolled ~40-line client and not a bot framework: python-telegram-bot v20+
and aiogram are asyncio-only, which fights Celery's synchronous prefork workers. This
phase needs exactly three Bot API methods (``getMe``/``sendMessage``/``getUpdates``),
so a raw ``httpx.Client`` is the lean, correct fit.

SECURITY — token confinement (RESEARCH Pitfall 5 / threat T-05-07): the bot token is
interpolated into the base URL *here and only here* (``/bot{token}``). Because the Bot
API carries the token in the URL path, this module MUST NEVER log request or response
URLs, nor the client repr — doing so would write the token into
``docker compose logs`` forever. Callers that need to log an error log
``type(exc).__name__`` plus a redacted endpoint name only, never the URL. There are no
logging calls in this module by design.

The Bot API response envelope is always
``{"ok": bool, "result"?: ..., "description"?: str, "error_code"?: int}``
[core.telegram.org/bots/api — "Making requests"]; every method returns the parsed dict
verbatim so callers can branch on ``ok`` / ``error_code``.

``respx`` is NOT installed; tests inject an ``httpx.MockTransport`` via the ``transport``
kwarg — the single seam that keeps every test off the real network.
"""
import httpx
from django.conf import settings

class TelegramClient:
    """Thin sync wrapper around ``httpx.Client`` for the three Bot API methods this
    project uses. Constructed from a bot token; the token appears nowhere but the base
    URL below. ``timeout`` defaults to 10s so an unreachable api.telegram.org
    (e.g. blocked from Iranian networks — RESEARCH Pitfall 7) fails fast instead of
    hanging a worker. Tests pass a ``transport`` (``httpx.MockTransport``); production
    callers never do.
    """

    def __init__(
        self,
        token: str,
        timeout: float = 10.0,
        transport: httpx.BaseTransport | None = None,
    ):
        self._client = httpx.Client(
            base_url=f"https://api.telegram.org/bot{token}",
            timeout=timeout,
            transport=transport,
        )

    def send_message(self, chat_id: str, text: str) -> dict:
        """POST /sendMessage. Text is clamped to 4096 chars defensively (Pitfall 9).
        Returns the parsed ``{"ok": ...}`` envelope."""
        resp = self._client.post(
            "/sendMessage",
            json={"chat_id": chat_id, "text": text[:4096]},
        )
        return resp.json()

    def get_updates(self, offset: int | None) -> dict:
        """GET /getUpdates as a short poll (``timeout=0``), restricted to message
        updates. ``offset`` confirms all updates with a lower id (Telegram deletes them
        server-side); pass ``None`` on a fresh install to fetch the backlog.

        Short poll only (D-02 / Pattern 3): a 30s beat cadence has no use for a long
        poll, which would occupy a prefork worker for most of each interval."""
        params: dict = {"timeout": 0, "allowed_updates": '["message"]'}
        if offset is not None:
            params["offset"] = offset
        return self._client.get("/getUpdates", params=params).json()

    def get_me(self) -> dict:
        """GET /getMe — returns the parsed envelope (used by the poll task for a cheap
        one-time bot-username sanity check)."""
        return self._client.get("/getMe").json()


def telegram_client() -> TelegramClient:
    """The ONE construction seam channels and tasks use, and the one tests monkeypatch.

    Callers MUST short-circuit (report ``not_configured``) before invoking this when
    ``settings.TELEGRAM_BOT_TOKEN`` is empty — an empty token would build a client whose
    URL is ``/bot/...`` and every call would 404. Keeping construction behind this
    factory means no other module ever interpolates ``TELEGRAM_BOT_TOKEN`` (Pitfall 5).
    """
    return TelegramClient(settings.TELEGRAM_BOT_TOKEN)
