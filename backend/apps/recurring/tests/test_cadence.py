"""Jalali-month cadence stepper tests (D-11).

Every EXPECTED Gregorian literal below was LIVE-COMPUTED against the installed
jdatetime 5.3.0 inside the running backend container (the Phase 2 precedent for
never trusting illustrative dates -- STATE.md Plan 02-01 live-verification note),
then hardcoded here. Anchors are shown with their Jalali equivalents in comments.

The installed jdatetime 5.3.0 does NOT expose ``j_days_in_month`` (the RESEARCH
sample assumed it); the helper derives month length from "first of next Jalali
month minus one day", so these tests also pin that derivation is correct.
"""
import datetime as dt

import jdatetime

from apps.recurring.cadence import next_jalali_month


def test_steps_one_jalali_month_same_day():
    # 1404-07-15 (Mehr 15) -> 1404-08-15 (Aban 15); no clamp, day preserved.
    anchor = dt.date(2025, 10, 7)
    assert jdatetime.date.fromgregorian(date=anchor) == jdatetime.date(1404, 7, 15)
    result = next_jalali_month(anchor)
    assert result == dt.date(2025, 11, 6)
    assert jdatetime.date.fromgregorian(date=result) == jdatetime.date(1404, 8, 15)


def test_day_31_clamps_into_30_day_month():
    # 1404-06-31 (Shahrivar 31) -> Mehr has 30 days -> clamp to 1404-07-30.
    anchor = dt.date(2025, 9, 22)
    assert jdatetime.date.fromgregorian(date=anchor) == jdatetime.date(1404, 6, 31)
    result = next_jalali_month(anchor)
    assert result == dt.date(2025, 10, 22)
    assert jdatetime.date.fromgregorian(date=result) == jdatetime.date(1404, 7, 30)


def test_day_30_clamps_into_non_leap_esfand_29():
    # 1404-11-30 (Bahman 30) -> Esfand 1404 is non-leap (29 days) -> clamp to 29.
    anchor = dt.date(2026, 2, 19)
    assert jdatetime.date.fromgregorian(date=anchor) == jdatetime.date(1404, 11, 30)
    result = next_jalali_month(anchor)
    assert result == dt.date(2026, 3, 20)
    assert jdatetime.date.fromgregorian(date=result) == jdatetime.date(1404, 12, 29)


def test_esfand_30_leap_rolls_year_into_farvardin():
    # 1403-12-30 (Esfand 30, leap year) -> month 12->1 rolls the Jalali year;
    # Farvardin has 31 days so day 30 survives -> 1404-01-30.
    anchor = dt.date(2025, 3, 20)
    assert jdatetime.date.fromgregorian(date=anchor) == jdatetime.date(1403, 12, 30)
    result = next_jalali_month(anchor)
    assert result == dt.date(2025, 4, 19)
    assert jdatetime.date.fromgregorian(date=result) == jdatetime.date(1404, 1, 30)


def test_month_12_rolls_into_month_1_next_year():
    # 1404-12-10 -> 1405-01-10; year increments on the 12->1 roll.
    anchor = dt.date(2026, 3, 1)
    assert jdatetime.date.fromgregorian(date=anchor) == jdatetime.date(1404, 12, 10)
    result = next_jalali_month(anchor)
    assert result == dt.date(2026, 3, 30)
    assert jdatetime.date.fromgregorian(date=result) == jdatetime.date(1405, 1, 10)


def test_returns_gregorian_date_type():
    result = next_jalali_month(dt.date(2025, 10, 7))
    assert isinstance(result, dt.date)
    assert not isinstance(result, jdatetime.date)
