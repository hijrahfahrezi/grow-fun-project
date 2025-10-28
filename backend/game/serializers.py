# game/serializers.py
from rest_framework import serializers
from .models import Profile, SeedType, UserPlant, UserSeedInventory

# Serializer login (tidak berubah)
class Web3LoginSerializer(serializers.Serializer):
    wallet_address = serializers.CharField(max_length=44)
    signature = serializers.CharField(max_length=128) # Signature dalam base58

# Serializer Tipe Bibit (TAMBAHKAN cooldown_minutes)
class SeedTypeSerializer(serializers.ModelSerializer):
    class Meta:
        model = SeedType
        # Tambahkan cooldown_minutes ke field yang diserialisasi
        fields = ['id', 'name', 'price_in_grow', 'harvest_reward_in_grow', 'cooldown_minutes']

# Serializer Tanaman User (TAMBAHKAN last_watered_at)
class UserPlantSerializer(serializers.ModelSerializer):
    seed_type = SeedTypeSerializer(read_only=True) # Tampilkan detail SeedType

    class Meta:
        model = UserPlant
        # Tambahkan last_watered_at
        fields = ['id', 'seed_type', 'water_level', 'is_ready_to_harvest', 'planted_at', 'last_watered_at']

# Serializer Inventaris Bibit User (Tampilkan detail SeedType)
class UserSeedInventorySerializer(serializers.ModelSerializer):
    seed_type = SeedTypeSerializer(read_only=True)

    class Meta:
        model = UserSeedInventory
        fields = ['id', 'seed_type', 'quantity']

# Serializer Profil User (tidak berubah)
class ProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = Profile
        fields = ['wallet_address', 'water_balance']

# Serializer utama untuk status game (otomatis mengambil field baru dari serializer relasi)
class GameStateSerializer(serializers.Serializer):
    profile = ProfileSerializer()
    plants = UserPlantSerializer(many=True)
    inventory = UserSeedInventorySerializer(many=True)

# Serializer untuk input (tidak berubah)
class PlantSeedSerializer(serializers.Serializer):
    inventory_id = serializers.IntegerField()

class WaterPlantSerializer(serializers.Serializer):
    plant_id = serializers.IntegerField()

class HarvestPlantSerializer(serializers.Serializer):
    plant_id = serializers.IntegerField()

class VerifyPurchaseSerializer(serializers.Serializer):
    transaction_signature = serializers.CharField(max_length=128)
    item_type = serializers.ChoiceField(choices=['water', 'seed'])
    item_id = serializers.IntegerField() # ID untuk SeedType, atau 0 untuk air
    quantity = serializers.IntegerField(min_value=1) # Validasi quantity >= 1
