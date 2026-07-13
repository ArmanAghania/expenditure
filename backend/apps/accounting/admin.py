from apps.core.admin import OwnedModelAdmin, admin_site

from .models import Account, Category, IncomeSource, Transaction


class AccountAdmin(OwnedModelAdmin):
    list_display = ("name", "currency", "opening_balance", "is_archived")
    list_filter = ("currency", "is_archived")


class CategoryAdmin(OwnedModelAdmin):
    list_display = ("name", "category_type")
    list_filter = ("category_type",)


class IncomeSourceAdmin(OwnedModelAdmin):
    list_display = ("name", "is_archived")
    list_filter = ("is_archived",)


class TransactionAdmin(OwnedModelAdmin):
    list_display = ("kind", "account", "category", "income_source", "amount", "date")
    list_filter = ("kind",)
    # First real consumer of OwnedModelAdmin's FK-scoping mechanism (mandated by
    # its docstring): scopes edit-view FK dropdowns to the row's owner AND
    # rejects any cross-owner FK assignment at save time, on add and edit both.
    owner_scoped_fk_fields = ("account", "category", "income_source")


admin_site.register(Account, AccountAdmin)
admin_site.register(Category, CategoryAdmin)
admin_site.register(IncomeSource, IncomeSourceAdmin)
admin_site.register(Transaction, TransactionAdmin)
