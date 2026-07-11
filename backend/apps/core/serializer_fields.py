from rest_framework import serializers

from .dates import gregorian_to_jalali_str, jalali_str_to_gregorian


class JalaliDateField(serializers.Field):
    """Accepts/emits Jalali 'YYYY-MM-DD' strings over the wire; the underlying
    model field this wraps is always a standard Django DateField (Gregorian).
    Use this ONLY when the client explicitly requested Jalali representation
    (e.g. based on UserSettings.calendar_pref) -- do not make this the default
    for every date field regardless of locale."""

    def to_representation(self, value):
        return gregorian_to_jalali_str(value)

    def to_internal_value(self, data):
        try:
            return jalali_str_to_gregorian(data)
        except (ValueError, TypeError) as exc:
            raise serializers.ValidationError(
                "Invalid Jalali date. Expected 'YYYY-MM-DD'."
            ) from exc
