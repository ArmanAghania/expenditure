"""Jalali-month cadence stepper (D-11).

"Monthly" for an Iranian user managing bills/installments means the same Jalali
day-of-month each Jalali month (whose Gregorian date shifts ~19-21 days), NOT a
fixed Gregorian-month step (which would drift against the calendar the user
thinks in -- 06-RESEARCH.md, PITFALLS Pitfall 4). So the cadence advances by one
JALALI month via jdatetime and stores the result Gregorian (dates are Gregorian
at rest per D-10; jdatetime lives only at this boundary, mirroring
apps/core/dates.py).

The installed jdatetime 5.3.0 does NOT expose a ``j_days_in_month`` accessor (the
RESEARCH sample assumed one; live-confirmed absent inside the container). Month
length is therefore derived as "first of the next Jalali month, minus one day".
"""
import datetime as dt

import jdatetime


def _days_in_jalali_month(year: int, month: int) -> int:
    """Length of Jalali (year, month), derived without ``j_days_in_month``:
    the day-of-month of (first of the following Jalali month - 1 day). Correctly
    yields 31 (Farvardin-Shahrivar), 30 (Mehr-Bahman), and 29/30 for Esfand
    (leap-year-dependent)."""
    if month == 12:
        next_year, next_month = year + 1, 1
    else:
        next_year, next_month = year, month + 1
    first_of_next = jdatetime.date(next_year, next_month, 1).togregorian()
    last_day = first_of_next - dt.timedelta(days=1)
    return jdatetime.date.fromgregorian(date=last_day).day


def next_jalali_month(greg: dt.date, anchor_day: int | None = None) -> dt.date:
    """Advance a Gregorian date by ONE Jalali month, clamping the day to the
    target Jalali month's length, and return a Gregorian ``datetime.date``.

    Clamping handles the short-month cases (a day-31 anchor stepping into a
    30-day month -> 30; an Esfand step landing in a non-leap year -> 29). The
    month 12 -> 1 roll increments the Jalali year.

    ``anchor_day`` is the INTENDED Jalali day-of-month to clamp from each period
    (CR-01). Threading it lets the caller preserve the original anchor across a
    run of short months: without it the day would be re-derived from the
    incoming date -- which is itself the previously-clamped result -- so once any
    short month forced a clamp (e.g. 31 -> Mehr's 30) the anchor would be lost
    forever and never restored in a later 31-day month. When omitted it defaults
    to the incoming date's Jalali day (backward-compatible single-step behavior).
    """
    j = jdatetime.date.fromgregorian(date=greg)
    year, month = j.year, j.month + 1
    if anchor_day is None:
        anchor_day = j.day
    if month > 12:
        year, month = year + 1, 1
    day = min(anchor_day, _days_in_jalali_month(year, month))
    return jdatetime.date(year, month, day).togregorian()
