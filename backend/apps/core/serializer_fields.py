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


class OwnedPrimaryKeyRelatedField(serializers.PrimaryKeyRelatedField):
    """PrimaryKeyRelatedField whose queryset is scoped to request.user via the
    OwnedQuerySet.for_user() convention. Cross-owner IDs 400 as 'object does
    not exist' -- indistinguishable from a nonexistent ID, matching the viewset
    layer's 404-not-403 convention."""

    def get_queryset(self):
        request = self.context.get("request")
        user = getattr(request, "user", None)
        return super().get_queryset().for_user(user)
