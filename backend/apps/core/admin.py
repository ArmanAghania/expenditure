from django.contrib import admin
from django.core.exceptions import ValidationError


class SuperuserAdminSite(admin.AdminSite):
    """Custom AdminSite gated on `is_superuser`, not just `is_staff` — mounted at a
    non-default URL path (see settings.ADMIN_URL / config/urls.py) so the Django admin,
    named in PITFALLS.md as the single most dangerous multi-tenant data-leak vector, is
    reachable only by trusted superuser accounts, and never at the default `/admin/` path.
    """

    site_header = "Expenditure Ops"

    def has_permission(self, request):
        return bool(request.user and request.user.is_active and request.user.is_superuser)


admin_site = SuperuserAdminSite(name="ops_admin")


class OwnedModelAdmin(admin.ModelAdmin):
    """Base for admin registrations of OwnedModel subclasses. Access is already
    superuser-gated by SuperuserAdminSite; this adds a second layer so FK dropdowns
    for owner-scoped relations never show cross-owner options when editing an
    existing object, and every list view surfaces the owner column explicitly.

    Every later phase's ModelAdmin for an owned model MUST inherit this class and
    declare `owner_scoped_fk_fields`, never register a bare admin.ModelAdmin over an
    OwnedModel subclass (see 01-05-PLAN.md threat T-01-04).
    """

    owner_scoped_fk_fields: tuple[str, ...] = ()

    def get_list_display(self, request):
        base = super().get_list_display(request)
        return tuple(base) + ("owner",) if "owner" not in base else base

    def formfield_for_foreignkey(self, db_field, request, **kwargs):
        formfield = super().formfield_for_foreignkey(db_field, request, **kwargs)
        object_id = request.resolver_match.kwargs.get("object_id")
        if db_field.name in self.owner_scoped_fk_fields and object_id:
            obj = self.get_object(request, object_id)
            if obj is not None:
                formfield.queryset = formfield.queryset.filter(owner=obj.owner)
        return formfield

    def save_model(self, request, obj, form, change):
        # formfield_for_foreignkey above can only scope FK dropdowns on the edit view
        # (it needs an existing object_id to know the target owner) — on the "add" view
        # there is no object yet, so the dropdown is unfiltered. This is the second,
        # unconditional layer of defense: reject the save outright — on both add and
        # edit — if any owner_scoped_fk_fields relation belongs to a different owner
        # than the object itself, so a cross-owner-inconsistent row can never persist.
        for field_name in self.owner_scoped_fk_fields:
            related = getattr(obj, field_name, None)
            if related is not None and related.owner_id != obj.owner_id:
                raise ValidationError(f"{field_name} must belong to the same owner.")
        super().save_model(request, obj, form, change)
