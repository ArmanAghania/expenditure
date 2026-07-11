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
    Raises ValueError on an invalid Jalali date (e.g. Esfand 30 in a non-leap year)
    -- callers (the serializer field below) must translate this into a
    DRF ValidationError, never let it propagate as a 500."""
    year, month, day = (int(p) for p in value.split("-"))
    j = jdatetime.date(year, month, day)  # raises ValueError if invalid
    return j.togregorian()
