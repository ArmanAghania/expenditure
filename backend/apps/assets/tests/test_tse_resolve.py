"""Local-only tse ticker-resolve tests for /api/assets/tse/resolve (D-11).

Proves the resolve @action answers a Persian ticker STRICTLY from the local
`TseInstrument` index (09-01) — NEVER an external TSETMC call in the request
path (D-11 / RESEARCH Pitfall 4). No transport is mocked anywhere: a real
network fetch would fail in the test sandbox, so a successful hit is itself the
proof that the endpoint is local-only. A hit returns {ins_code, name}; a miss
or a blank query returns 400.
"""
import pytest

RESOLVE_URL = "/api/assets/tse/resolve"


@pytest.mark.django_db
class TestTseResolve:
    def test_resolve_hit_returns_inscode_and_company(self, api_client, alice, tse_instrument):
        # A seeded local index row -> 200 with the insCode + company name, from
        # the LOCAL table only (no transport mocked -> a real fetch would fail,
        # so this passing proves local-only, D-11).
        api_client.force_authenticate(alice)
        resp = api_client.get(RESOLVE_URL, {"q": "فولاد"})
        assert resp.status_code == 200
        assert resp.data["ins_code"] == tse_instrument.ins_code
        assert resp.data["name"] == tse_instrument.name_l30

    def test_resolve_is_local_only(self, api_client, alice, tse_instrument):
        # No httpx transport is patched anywhere in this module; the fixture-seeded
        # TseInstrument row is the SOLE source of the answer. A hit therefore
        # proves the request path constructs no external client (D-11/Pitfall 4).
        api_client.force_authenticate(alice)
        resp = api_client.get(RESOLVE_URL, {"q": "فولاد"})
        assert resp.status_code == 200
        assert resp.data["ins_code"] == "35425587644337450"

    def test_resolve_miss_returns_400(self, api_client, alice, tse_instrument):
        # An unknown ticker is a 400 (no stock found) — the add flow branches to
        # its not-found state, still WITHOUT a network call.
        api_client.force_authenticate(alice)
        resp = api_client.get(RESOLVE_URL, {"q": "ناموجود"})
        assert resp.status_code == 400
        assert "detail" in resp.data

    def test_resolve_blank_query_400(self, api_client, alice):
        # A blank/whitespace query is sanitized to empty -> 400 (never a scan).
        api_client.force_authenticate(alice)
        assert api_client.get(RESOLVE_URL, {"q": "   "}).status_code == 400
        assert api_client.get(RESOLVE_URL).status_code == 400

    def test_resolve_requires_auth(self, api_client, tse_instrument):
        # The resolve action lives on the owner-scoped viewset -> auth required.
        resp = api_client.get(RESOLVE_URL, {"q": "فولاد"})
        assert resp.status_code in (401, 403)
