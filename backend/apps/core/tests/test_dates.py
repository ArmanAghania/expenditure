"""Gregorian<->Jalali round-trip tests for apps/core/dates.py + serializer_fields.py,
per RESEARCH.md Pattern 2 and PITFALLS.md Pitfall 4's mandatory leap-year/Nowruz
round-trip coverage. The literal Gregorian dates below were live-confirmed via a real
`jdatetime` call inside the backend container during implementation (RESEARCH.md
Assumptions Log A1 flags its own illustrative dates as unverified) -- do not
"correct" these values without re-running that live check.

Live-confirmation command run during implementation (2026-07-12), inside the built
backend Docker image:

    docker compose exec backend python -c "
    import jdatetime
    print('1403-12-30 ->', jdatetime.date(1403, 12, 30).togregorian().isoformat())
    print('1404-01-01 ->', jdatetime.date(1404, 1, 1).togregorian().isoformat())
    try:
        jdatetime.date(1404, 12, 30)
        print('1404-12-30 -> DID NOT RAISE (unexpected)')
    except ValueError as e:
        print('1404-12-30 -> ValueError (expected):', e)
    "

Actual output:
    1403-12-30 -> 2025-03-20
    1404-01-01 -> 2025-03-21
    1404-12-30 -> ValueError (expected): day is out of range for month
"""
import datetime as dt

import pytest

from apps.core.dates import gregorian_to_jalali_str, jalali_str_to_gregorian

# LIVE-CONFIRMED VALUES (see module docstring for the exact command + output).
LEAP_YEAR_CASES = [
    ("1403-12-30", "2025-03-20"),  # last day of a LEAP Esfand
    ("1404-01-01", "2025-03-21"),  # Nowruz immediately following
]

NON_LEAP_YEAR_INVALID_CASES = ["1404-12-30"]  # Esfand 30 does NOT exist in a non-leap year


@pytest.mark.parametrize("jalali_str,expected_gregorian_iso", LEAP_YEAR_CASES)
def test_jalali_to_gregorian_leap_and_nowruz_boundary(jalali_str, expected_gregorian_iso):
    result = jalali_str_to_gregorian(jalali_str)
    assert result == dt.date.fromisoformat(expected_gregorian_iso)


@pytest.mark.parametrize("jalali_str,expected_gregorian_iso", LEAP_YEAR_CASES)
def test_round_trip_gregorian_back_to_same_jalali_string(jalali_str, expected_gregorian_iso):
    gregorian = dt.date.fromisoformat(expected_gregorian_iso)
    assert gregorian_to_jalali_str(gregorian) == jalali_str


@pytest.mark.parametrize("invalid_jalali_str", NON_LEAP_YEAR_INVALID_CASES)
def test_esfand_30_rejected_in_non_leap_year(invalid_jalali_str):
    with pytest.raises(ValueError):
        jalali_str_to_gregorian(invalid_jalali_str)


def test_serializer_field_returns_validation_error_not_500():
    from rest_framework import serializers as drf_serializers

    from apps.core.serializer_fields import JalaliDateField

    field = JalaliDateField()
    with pytest.raises(drf_serializers.ValidationError):
        field.to_internal_value("1404-12-30")


@pytest.mark.parametrize("non_string_value", [20260101, ["2026", "01", "01"], {"y": 2026}, 3.14, True])
def test_serializer_field_rejects_non_string_input_with_400_not_500(non_string_value):
    """CR-01 regression: a non-string, non-null JSON payload (int/list/dict/etc.)
    must raise a DRF ValidationError (-> 400), never an uncaught AttributeError
    (-> unhandled 500)."""
    from rest_framework import serializers as drf_serializers

    from apps.core.serializer_fields import JalaliDateField

    field = JalaliDateField()
    with pytest.raises(drf_serializers.ValidationError):
        field.to_internal_value(non_string_value)


@pytest.mark.parametrize("non_string_value", [20260101, ["2026", "01", "01"]])
def test_jalali_str_to_gregorian_raises_typeerror_not_attributeerror(non_string_value):
    """Underlying conversion helper must raise TypeError (not AttributeError) for
    non-string input, so the serializer field's existing
    except (ValueError, TypeError) clause catches it."""
    with pytest.raises(TypeError):
        jalali_str_to_gregorian(non_string_value)
