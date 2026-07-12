from apps.core.admin import OwnedModelAdmin, admin_site

from .models import Account, Category


class AccountAdmin(OwnedModelAdmin):
    list_display = ("name", "currency", "opening_balance", "is_archived")
    list_filter = ("currency", "is_archived")


class CategoryAdmin(OwnedModelAdmin):
    list_display = ("name", "category_type")
    list_filter = ("category_type",)


admin_site.register(Account, AccountAdmin)
admin_site.register(Category, CategoryAdmin)
