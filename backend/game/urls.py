# game/urls.py
from django.urls import path
from .views import (
    Web3LoginView, 
    GameStateView,
    VerifyPurchaseView,
    PlantSeedView,
    WaterPlantView,
    HarvestPlantView,
    BurnProgressView  # <-- Impor view baru
)
from rest_framework_simplejwt.views import TokenRefreshView

urlpatterns = [
    # Auth
    path('auth/login/', Web3LoginView.as_view(), name='web3_login'),
    path('auth/token/refresh/', TokenRefreshView.as_view(), name='token_refresh'),
    
    # Game State
    path('game/state/', GameStateView.as_view(), name='game_state'),
    
    # Game Actions
    path('game/plant/', PlantSeedView.as_view(), name='plant_seed'),
    path('game/water/', WaterPlantView.as_view(), name='water_plant'),
    path('game/harvest/', HarvestPlantView.as_view(), name='harvest_plant'),
    
    # Shop
    path('shop/verify-purchase/', VerifyPurchaseView.as_view(), name='verify_purchase'),

    # --- URL BARU UNTUK BURN PROGRESS ---
    path('burn-progress/', BurnProgressView.as_view(), name='burn_progress'),
]
