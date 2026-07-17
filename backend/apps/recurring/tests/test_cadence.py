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


def test_anchor_day_defaults_to_incoming_day_when_omitted():
    # Backward-compat: with no anchor_day, the day is derived from the incoming
    # date (1404-06-31 -> clamp to Mehr's 30), matching the pre-CR-01 behavior.
    anchor = dt.date(2025, 9, 22)  # 1404-06-31 (Shahrivar 31)
    result = next_jalali_month(anchor)
    assert jdatetime.date.fromgregorian(date=result) == jdatetime.date(1404, 7, 30)


def test_anchor_day_survives_a_run_of_short_months():
    # CR-01 regression: a day-31 anchor stepped through the 30-day Mehr..Bahman
    # months AND a non-leap 29-day Esfand must RETURN to 31 in the next 31-day
    # month -- proving the anchor is not lost once a short month forces a clamp.
    #
    # Chain from Farvardin 1404-01-31 (a 31-day month), threading the anchor
    # day (31) into every step exactly as materialize_recurring_occurrences does.
    anchor_start = dt.date(2025, 4, 20)  # 1404-01-31 (Farvardin 31)
    assert jdatetime.date.fromgregorian(date=anchor_start) == jdatetime.date(1404, 1, 31)
    anchor_day = jdatetime.date.fromgregorian(date=anchor_start).day
    assert anchor_day == 31

    # Walk 12 Jalali months, always clamping from the true anchor (31).
    jalali_days = []
    greg = anchor_start
    for _ in range(12):
        greg = next_jalali_month(greg, anchor_day)
        jalali_days.append(jdatetime.date.fromgregorian(date=greg))

    # Farvardin..Shahrivar (months 2..6) have 31 days -> stay 31.
    assert jalali_days[0] == jdatetime.date(1404, 2, 31)
    assert jalali_days[4] == jdatetime.date(1404, 6, 31)
    # Mehr (month 7, 30 days) clamps to 30 -- but the anchor is NOT lost.
    assert jalali_days[5] == jdatetime.date(1404, 7, 30)
    # Esfand 1404 is non-leap (29 days) -> clamp to 29.
    assert jalali_days[10] == jdatetime.date(1404, 12, 29)
    # The very next month, Farvardin 1405 (31 days), RETURNS to 31 (pre-CR-01
    # this stayed 29 forever -- the drift bug).
    assert jalali_days[11] == jdatetime.date(1405, 1, 31)
