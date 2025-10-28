# grow_backend/urls.py

from django.contrib import admin
from django.urls import path, include

urlpatterns = [
    path('admin/', admin.site.urls),
    # Arahkan semua request 'api/' ke aplikasi 'game'
    path('api/', include('game.urls')),
]
