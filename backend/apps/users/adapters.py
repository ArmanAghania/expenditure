"""Headless adapter customization point for `allauth.headless`.

Wired via `settings.HEADLESS_ADAPTER` so any future Phase needing to reshape allauth
headless's JSON payloads (e.g. adding extra user fields to the serialized user dict)
has exactly one place to do it, rather than monkeypatching allauth internals.

No override is implemented in Phase 1: `DefaultHeadlessAdapter`'s stock behavior
already satisfies every assertion in `apps/users/tests/test_signup.py`,
`test_login_logout.py`, and `test_password_reset.py` — verified live against
`HEADLESS_SERVE_SPECIFICATION`'s generated `/_allauth/openapi.json` and the actual
pytest run (see 01-07-SUMMARY.md). In particular, email enumeration (T-01-05) is
already mitigated by allauth's own `ACCOUNT_PREVENT_ENUMERATION` setting (default
`True`, never overridden here) rather than needing a custom adapter — so this
subclass stays a pure passthrough.
"""

from allauth.headless.adapter import DefaultHeadlessAdapter


class HeadlessAdapter(DefaultHeadlessAdapter):
    """Passthrough subclass — see module docstring for why no override exists yet."""
