# game/admin.py
from django.contrib import admin
from .models import Profile, SeedType, UserPlant, UserSeedInventory

admin.site.register(Profile)
admin.site.register(SeedType)
admin.site.register(UserPlant)
admin.site.register(UserSeedInventory)
