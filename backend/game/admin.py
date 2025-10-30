# game/admin.py
from django.contrib import admin
from .models import Profile, SeedType, UserPlant, UserSeedInventory, GameStats

admin.site.register(Profile)
admin.site.register(SeedType)
admin.site.register(UserPlant)
admin.site.register(UserSeedInventory)
admin.site.register(GameStats)
