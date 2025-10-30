# game/serializers.py
from rest_framework import serializers
from .models import Profile, SeedType, UserPlant, UserSeedInventory, GameStats # Tambahkan GameStats

# Serializer login
class Web3LoginSerializer(serializers.Serializer):
    wallet_address = serializers.CharField(max_length=44)
    signature = serializers.CharField(max_length=128) # Signature dalam base58

# Serializer Tipe Bibit (Sertakan cooldown_minutes)
class SeedTypeSerializer(serializers.ModelSerializer):
    class Meta:
        model = SeedType
        fields = ['id', 'name', 'price_in_grow', 'harvest_reward_in_grow', 'cooldown_minutes']

# Serializer Tanaman User (Sertakan last_watered_at)
class UserPlantSerializer(serializers.ModelSerializer):
    seed_type = SeedTypeSerializer(read_only=True)
    class Meta:
        model = UserPlant
        fields = ['id', 'seed_type', 'water_level', 'is_ready_to_harvest', 'planted_at', 'last_watered_at']

# Serializer Inventaris Bibit User
class UserSeedInventorySerializer(serializers.ModelSerializer):
    seed_type = SeedTypeSerializer(read_only=True)
    class Meta:
        model = UserSeedInventory
        fields = ['id', 'seed_type', 'quantity']

# Serializer Profil User
class ProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = Profile
        fields = ['wallet_address', 'water_balance']

# Serializer utama untuk status game
class GameStateSerializer(serializers.Serializer):
    profile = ProfileSerializer()
    plants = UserPlantSerializer(many=True)
    inventory = UserSeedInventorySerializer(many=True)

# --- SERIALIZER BARU UNTUK STATS ---
class GameStatsSerializer(serializers.ModelSerializer):
    class Meta:
        model = GameStats
        fields = ['total_grow_spent', 'burn_target']
# -----------------------------------

# Serializer untuk input
class PlantSeedSerializer(serializers.Serializer):
    inventory_id = serializers.IntegerField()

class WaterPlantSerializer(serializers.Serializer):
    plant_id = serializers.IntegerField()

class HarvestPlantSerializer(serializers.Serializer):
    plant_id = serializers.IntegerField()

class VerifyPurchaseSerializer(serializers.Serializer):
    transaction_signature = serializers.CharField(max_length=128)
    item_type = serializers.ChoiceField(choices=['water', 'seed'])
    item_id = serializers.IntegerField()
    quantity = serializers.IntegerField(min_value=1) # Validasi quantity >= 1
