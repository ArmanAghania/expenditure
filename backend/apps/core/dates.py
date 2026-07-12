"""Gregorian <-> Jalali conversion utilities. PITFALLS.md Pitfall 4's hard rule:
PostgreSQL columns are ALWAYS Gregorian (`django.db.models.DateField`). jdatetime
objects/strings exist ONLY at this module's boundary — never store one, never use
one as a model `default=`, never pass one through `isinstance(x, datetime.date)`
assuming it behaves like a stdlib date (jdatetime.date is not a datetime.date
subclass)."""
import datetime as dt

import jdatetime


def gregorian_to_jalali_str(value: dt.date) -> str:
    """dt.date -> 'YYYY-MM-DD' Jalali string, for API output when the client
    wants Jalali display."""
    j = jdatetime.date.fromgregorian(date=value)
    return j.strftime("%Y-%m-%d")


def jalali_str_to_gregorian(value: str) -> dt.date:
    """'YYYY-MM-DD' Jalali string (user input) -> dt.date for storage.
    Raises TypeError if value isn't a string at all, and ValueError on an
    invalid Jalali date (e.g. Esfand 30 in a non-leap year) or malformed
    string -- callers (the serializer field below) must translate both into
    a DRF ValidationError, never let it propagate as a 500."""
    if not isinstance(value, str):
        raise TypeError(f"Expected a 'YYYY-MM-DD' string, got {type(value).__name__}")
    year, month, day = (int(p) for p in value.split("-"))
    j = jdatetime.date(year, month, day)  # raises ValueError if invalid
    return j.togregorian()
