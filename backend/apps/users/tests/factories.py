import factory

from apps.users.models import User, UserSettings


class UserFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = User

    email = factory.Sequence(lambda n: f"user{n}@example.com")
    is_active = True

    @factory.post_generation
    def password(self, create, extracted, **kwargs):
        raw_password = extracted or "test-pw-12345"
        self.set_password(raw_password)
        if create:
            self.save()


class UserSettingsFactory(factory.django.DjangoModelFactory):
    """update_or_create instead of a plain insert: Plan 02-02's post_save signal
    on User now auto-creates a UserSettings row as soon as `user=` (a SubFactory
    of UserFactory) is created, so a naive create() here would violate the
    OneToOneField's unique constraint. This preserves the ability to pass
    explicit overrides, e.g. UserSettingsFactory(user=alice, locale="en")."""

    class Meta:
        model = UserSettings

    user = factory.SubFactory(UserFactory)

    @classmethod
    def _create(cls, model_class, *args, **kwargs):
        user = kwargs.pop("user")
        obj, _ = model_class.objects.update_or_create(user=user, defaults=kwargs)
        return obj
