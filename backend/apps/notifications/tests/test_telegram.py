"""TelegramClient (sync httpx wrapper) — Plan 05-03 Task 1.

Every Bot API call is exercised against an injected ``httpx.MockTransport`` (the
``respx`` package is NOT installed and must not be added — see 05-RESEARCH.md Wave 0
Gaps). No test here ever touches the real network.

Security invariant under test (RESEARCH Pitfall 5 / threat T-05-07): the bot token
lives in the URL path (``/bot<token>/...``); the module must never log request URLs,
the client ``repr``, or ``resp.url``. ``test_module_never_logs_request_urls`` reads the
module source and asserts the leak-shaped tokens never appear.
"""
import json
from pathlib import Path

import httpx

from apps.notifications.telegram import TelegramClient
from apps.notifications import telegram as telegram_module


def _capture_transport(response: httpx.Response):
    """A MockTransport that records the single request it handles and replies with
    ``response``. Returns ``(transport, captured)`` where ``captured["request"]`` is the
    ``httpx.Request`` after a call."""
    captured = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["request"] = request
        return response

    return httpx.MockTransport(handler), captured


def test_send_message_posts_correct_payload():
    transport, captured = _capture_transport(
        httpx.Response(200, json={"ok": True, "result": {"message_id": 7}})
    )
    client = TelegramClient("SECRET-TOKEN", transport=transport)

    result = client.send_message("123", "hi")

    request = captured["request"]
    assert request.method == "POST"
    assert request.url.path.endswith("/sendMessage")
    assert json.loads(request.content) == {"chat_id": "123", "text": "hi"}
    assert result == {"ok": True, "result": {"message_id": 7}}


def test_send_message_clamps_to_4096():
    # Pitfall 9: Bot API rejects text over 4096 chars — the client clamps defensively.
    transport, captured = _capture_transport(httpx.Response(200, json={"ok": True}))
    client = TelegramClient("SECRET-TOKEN", transport=transport)

    client.send_message("123", "x" * 5000)

    body = json.loads(captured["request"].content)
    assert len(body["text"]) == 4096


def test_get_updates_params_with_offset():
    transport, captured = _capture_transport(
        httpx.Response(200, json={"ok": True, "result": []})
    )
    client = TelegramClient("SECRET-TOKEN", transport=transport)

    client.get_updates(offset=7)

    request = captured["request"]
    assert request.method == "GET"
    assert request.url.path.endswith("/getUpdates")
    params = request.url.params
    assert params["offset"] == "7"
    assert params["timeout"] == "0"  # short poll only (D-02 / Pattern 3)
    assert params["allowed_updates"] == '["message"]'


def test_get_updates_without_offset_omits_param():
    transport, captured = _capture_transport(
        httpx.Response(200, json={"ok": True, "result": []})
    )
    client = TelegramClient("SECRET-TOKEN", transport=transport)

    client.get_updates(offset=None)

    params = captured["request"].url.params
    assert "offset" not in params
    assert params["timeout"] == "0"


def test_get_me_returns_parsed_envelope():
    transport, captured = _capture_transport(
        httpx.Response(200, json={"ok": True, "result": {"username": "mybot"}})
    )
    client = TelegramClient("SECRET-TOKEN", transport=transport)

    result = client.get_me()

    assert captured["request"].url.path.endswith("/getMe")
    assert result == {"ok": True, "result": {"username": "mybot"}}


def test_timeout_default_is_ten_seconds():
    # Pitfall 7 / threat T-05-08: an unbounded send can hang a worker for minutes when
    # api.telegram.org is unreachable. The client always carries a 10s timeout.
    client = TelegramClient("SECRET-TOKEN")
    assert client._client.timeout.read == 10.0
    assert client._client.timeout.connect == 10.0


def test_module_never_logs_request_urls():
    """Static source assertion: the token leaks if the module ever logs the request URL,
    the client repr, or ``resp.url`` (RESEARCH Pitfall 5). None of those leak shapes may
    appear in the module text."""
    source = Path(telegram_module.__file__).read_text()
    assert "resp.url" not in source
    assert "response.url" not in source
    assert "str(self._client)" not in source
    assert "repr(self._client)" not in source
    # No logging call interpolates the base_url / client into a log line.
    assert ".url}" not in source
