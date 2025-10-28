# game/views.py

import os
import logging
import json
from django.conf import settings
from django.contrib.auth.models import User
from django.shortcuts import get_object_or_404
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status, permissions
from rest_framework_simplejwt.tokens import RefreshToken
from nacl.signing import VerifyKey
from base58 import b58decode
import time # Import time

# Model & Serializer
from .models import Profile, SeedType, UserPlant, UserSeedInventory
from .serializers import (
    Web3LoginSerializer, GameStateSerializer, PlantSeedSerializer,
    WaterPlantSerializer, HarvestPlantSerializer, VerifyPurchaseSerializer,
    ProfileSerializer
)

# --- IMPOR SOLDERS & SPL TOKEN ---
from solana.rpc.api import Client
from solana.rpc.commitment import Confirmed # Level komitmen
from solders.pubkey import Pubkey as PublicKey
from solders.keypair import Keypair
from solders.signature import Signature
from solana.rpc.types import TxOpts
from spl.token.client import Token
from spl.token.constants import TOKEN_PROGRAM_ID
from spl.token.instructions import get_associated_token_address # ATA function
# --------------------------------

# Setup logger
logger = logging.getLogger(__name__)

LOGIN_MESSAGE = "Sign this message to log in to grow.fun."

# --- HARGA AIR (0 DESIMAL) ---
WATER_PRICE_PER_UNIT_SMALLEST = 5000 # Harga 1 air = 5000 token (unit terkecil)
# -----------------------------

try:
    # 1. Baca variabel dari .env
    FAKE_GROW_MINT_ADDRESS_STR = os.environ['FAKE_GROW_MINT_ADDRESS']
    DEV_WALLET_ADDRESS_STR = os.environ['DEV_WALLET_ADDRESS']
    REWARD_WALLET_KEYPAIR_PATH = os.environ['REWARD_WALLET_KEYPAIR_PATH']
    SOLANA_RPC_URL = os.environ['SOLANA_RPC_URL']

    # 2. Paksa variabel menjadi string (str) dan hapus tanda kutip/spasi
    if isinstance(FAKE_GROW_MINT_ADDRESS_STR, bytes):
        FAKE_GROW_MINT_ADDRESS_STR = FAKE_GROW_MINT_ADDRESS_STR.decode('utf-8')
    if isinstance(DEV_WALLET_ADDRESS_STR, bytes):
        DEV_WALLET_ADDRESS_STR = DEV_WALLET_ADDRESS_STR.decode('utf-8')

    FAKE_GROW_MINT_ADDRESS_STR = str(FAKE_GROW_MINT_ADDRESS_STR).strip().strip('"').strip("'")
    DEV_WALLET_ADDRESS_STR = str(DEV_WALLET_ADDRESS_STR).strip().strip('"').strip("'")

    # 3. Konversi ke Pubkey menggunakan .from_string()
    FAKE_GROW_MINT_ADDRESS = PublicKey.from_string(FAKE_GROW_MINT_ADDRESS_STR)
    DEV_WALLET_ADDRESS = PublicKey.from_string(DEV_WALLET_ADDRESS_STR)

    # 4. Muat keypair .json menggunakan .from_bytes()
    with open(REWARD_WALLET_KEYPAIR_PATH, 'r') as f:
        secret_key_list = json.load(f)
        secret_key_bytes = bytes(secret_key_list)
    REWARD_WALLET_KEYPAIR = Keypair.from_bytes(secret_key_bytes)

    solana_client = Client(SOLANA_RPC_URL)
    logger.info("Solana Client dan ENV Var (solders) berhasil dimuat.")

except KeyError as e: logger.error(f"FATAL ERROR: Missing environment variable: {e}. Pastikan file .env Anda ada dan lengkap."); raise e
except FileNotFoundError: logger.error(f"FATAL ERROR: Reward wallet keypair file not found at {REWARD_WALLET_KEYPAIR_PATH}"); raise
except Exception as e: logger.error(f"FATAL ERROR: Gagal memuat ENV VARS atau Keypair: {e}"); raise e

# --- HELPER FUNCTIONS ---
def get_game_state_data(profile):
    plants = UserPlant.objects.filter(owner=profile); inventory = UserSeedInventory.objects.filter(owner=profile)
    serializer = GameStateSerializer({'profile': profile, 'plants': plants, 'inventory': inventory})
    return serializer.data

def parse_token_balance_changes(meta, user_wallet_str, dev_wallet_str, token_mint_str):
    if meta is None: logger.warning("parse_token_balance_changes dipanggil dengan meta=None"); return (0, 0)
    pre_balances = getattr(meta, 'pre_token_balances', []) or []
    post_balances = getattr(meta, 'post_token_balances', []) or []
    balances = {}
    for balance in pre_balances:
        if hasattr(balance, 'mint') and hasattr(balance, 'owner') and hasattr(balance, 'ui_token_amount') and hasattr(balance.ui_token_amount, 'amount'):
            if str(balance.mint) == token_mint_str: owner = str(balance.owner); amount_str = balance.ui_token_amount.amount; balances.setdefault(owner, {'pre': 0, 'post': 0})['pre'] = int(amount_str)
        else: logger.warning(f"Struktur pre_balance tidak lengkap: {balance}")
    for balance in post_balances:
        if hasattr(balance, 'mint') and hasattr(balance, 'owner') and hasattr(balance, 'ui_token_amount') and hasattr(balance.ui_token_amount, 'amount'):
            if str(balance.mint) == token_mint_str: owner = str(balance.owner); amount_str = balance.ui_token_amount.amount; balances.setdefault(owner, {'pre': 0, 'post': 0})['post'] = int(amount_str)
        else: logger.warning(f"Struktur post_balance tidak lengkap: {balance}")
    user_change = balances.get(user_wallet_str, {}).get('post', 0) - balances.get(user_wallet_str, {}).get('pre', 0)
    dev_change = balances.get(dev_wallet_str, {}).get('post', 0) - balances.get(dev_wallet_str, {}).get('pre', 0)
    return (user_change, dev_change)

# --- VIEWS ---
class Web3LoginView(APIView):
    permission_classes = [permissions.AllowAny]
    def post(self, request, *args, **kwargs):
        serializer = Web3LoginSerializer(data=request.data);
        if not serializer.is_valid(): return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        wallet_address = serializer.validated_data['wallet_address']; signature_b58 = serializer.validated_data['signature']
        try:
            verify_key = VerifyKey(b58decode(wallet_address)); message_bytes = LOGIN_MESSAGE.encode('utf-8'); signature_bytes = b58decode(signature_b58)
            verify_key.verify(message_bytes, signature_bytes)
            try: profile = Profile.objects.get(wallet_address=wallet_address); user = profile.user
            except Profile.DoesNotExist: user, created = User.objects.get_or_create(username=wallet_address); profile = Profile.objects.create(user=user, wallet_address=wallet_address, water_balance=0)
            refresh = RefreshToken.for_user(user); game_state = get_game_state_data(profile)
            return Response({'refresh': str(refresh), 'access': str(refresh.access_token), 'game_state': game_state}, status=status.HTTP_200_OK)
        except Exception as e: logger.error(f"Login_error: {e}"); return Response({'error': f"Login Gagal: {str(e)}"}, status=status.HTTP_400_BAD_REQUEST)

class GameStateView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    def get(self, request, *args, **kwargs): profile = request.user.profile; game_state = get_game_state_data(profile); return Response(game_state, status=status.HTTP_200_OK)

class VerifyPurchaseView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    def post(self, request, *args, **kwargs):
        serializer = VerifyPurchaseSerializer(data=request.data)
        if not serializer.is_valid(): return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        data = serializer.validated_data
        signature_str = data['transaction_signature']
        profile = request.user.profile
        item_type = data['item_type']
        item_id = data['item_id']
        quantity = data['quantity'] # Jumlah item yg dibeli

        try:
            # Bagian 1: Cek harga
            expected_price = 0
            seed_type = None # Definisikan di luar scope if
            if item_type == 'water':
                if quantity < 1: raise ValueError("Invalid quantity for water. Must be at least 1.")
                # Harga total = harga per unit * jumlah unit (0 desimal)
                expected_price = WATER_PRICE_PER_UNIT_SMALLEST * quantity
            elif item_type == 'seed':
                if quantity != 1: raise ValueError("Invalid quantity for seed. Expected 1.")
                seed_type = get_object_or_404(SeedType, id=item_id)
                expected_price = seed_type.price_in_grow # Harga bibit dari DB (sudah 0 desimal)
            if expected_price <= 0: raise ValueError("Invalid item or price.")

            # Bagian 2: Konfirmasi dan ambil detail transaksi
            inner_tx_data = None # Definisikan di luar scope try
            meta = None
            try:
                signature_obj = Signature.from_string(signature_str)
                logger.info(f"Mencoba konfirmasi transaksi {signature_str}...")
                confirm_resp = solana_client.confirm_transaction(signature_obj, Confirmed)

                # Cek error konfirmasi dulu
                if confirm_resp.value[0].err:
                     logger.error(f"Transaction confirmation failed for {signature_str}: {confirm_resp.value[0].err}")
                     raise RuntimeError(f"Transaction confirmation failed: {confirm_resp.value[0].err}")
                logger.info(f"Transaksi {signature_str} terkonfirmasi.")
                time.sleep(2) # Beri jeda

                tx_resp = solana_client.get_transaction(signature_obj, max_supported_transaction_version=0, commitment=Confirmed)
                if not tx_resp or not tx_resp.value: raise RuntimeError("Transaction detail not found after confirmation (tx_resp.value is None).")

                tx_detail = tx_resp.value # EncodedConfirmedTransactionWithStatusMeta

                # Akses data bersarang
                inner_tx_data = getattr(tx_detail, 'transaction', None)
                if inner_tx_data is None:
                    logger.error(f"Inner transaction data missing for {signature_str}. Full tx_detail: {repr(tx_detail)}")
                    raise RuntimeError("Inner transaction data missing.")

                meta = getattr(inner_tx_data, 'meta', None)
                if meta is None:
                    logger.error(f"Meta data is missing for confirmed transaction {signature_str}. Inner tx data: {repr(inner_tx_data)}")
                    raise RuntimeError("Transaction meta data is missing after confirmation.")

                # Cek apakah transaksi GAGAL di dalam meta
                if meta.err:
                    logger.error(f"Transaction {signature_str} confirmed but FAILED on-chain: {meta.err}")
                    raise RuntimeError(f"Transaction failed on-chain: {meta.err}")
                logger.info("Meta data ditemukan dan tidak ada error on-chain.")

            except Exception as fetch_confirm_error:
                # Tangkap error spesifik saat fetch/confirm
                logger.warning(f"Failed to fetch or confirm tx {signature_str}: {fetch_confirm_error}")
                # Bangkitkan ulang dengan pesan yang jelas
                raise RuntimeError(f"Transaction {signature_str} not confirmed or found: {fetch_confirm_error}") from fetch_confirm_error

            # Bagian 3: Validasi (Signer, Amount)
            # Akses signer dari data bersarang
            if inner_tx_data and hasattr(inner_tx_data, 'transaction') and hasattr(inner_tx_data.transaction, 'message') and hasattr(inner_tx_data.transaction.message, 'account_keys'):
                signers = inner_tx_data.transaction.message.account_keys
                if not signers or str(signers[0]) != profile.wallet_address:
                    raise ValueError("Transaction signer is not the logged-in user.")
            else:
                 logger.error(f"Could not find signers for {signature_str}. Inner tx data: {repr(inner_tx_data)}")
                 raise ValueError("Could not determine transaction signer.")

            user_wallet_str = profile.wallet_address; dev_wallet_str = DEV_WALLET_ADDRESS_STR; token_mint_str = FAKE_GROW_MINT_ADDRESS_STR
            try:
                user_change, dev_change = parse_token_balance_changes(meta, user_wallet_str, dev_wallet_str, token_mint_str)
            except Exception as parse_error:
                logger.error(f"Error parsing token balance changes for {signature_str}: {parse_error}")
                raise ValueError(f"Failed to parse transaction details: {parse_error}") from parse_error

            is_valid = (user_change == -int(expected_price) and dev_change == int(expected_price))
            if not is_valid:
                logger.error(f"VERIFICATION FAILED for {signature_str}. Expected: {expected_price}. Got UserChange: {user_change}, DevChange: {dev_change}")
                raise ValueError("Payment verification failed. Amount or destination mismatch.")

            # Bagian 4: Update Database (Jika semua validasi lolos)
            if item_type == 'water':
                profile.water_balance += quantity; profile.save()
            elif item_type == 'seed':
                inventory, created = UserSeedInventory.objects.get_or_create(owner=profile, seed_type=seed_type, defaults={'quantity': quantity})
                if not created: inventory.quantity += quantity; inventory.save()

            game_state = get_game_state_data(profile)
            return Response(game_state, status=status.HTTP_200_OK)

        # Tangkap error spesifik dulu
        except SeedType.DoesNotExist:
            return Response({'error': 'Invalid seed type ID.'}, status=status.HTTP_404_NOT_FOUND)
        except (ValueError, RuntimeError, TypeError) as validation_fetch_error: # Tangkap error validasi/fetch/runtime
            logger.error(f"Purchase verification failed: {validation_fetch_error}")
            # Kirim pesan error asli ke frontend
            return Response({'error': f"Verification failed: {str(validation_fetch_error)}"}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e: # Tangkap error tak terduga lainnya
            logger.exception(f"Unexpected error during purchase verification for {signature_str}: {e}") # Gunakan exception untuk traceback
            return Response({'error': 'An unexpected server error occurred.'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

class PlantSeedView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    def post(self, request, *args, **kwargs):
        serializer = PlantSeedSerializer(data=request.data);
        if not serializer.is_valid(): return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        inventory_id = serializer.validated_data['inventory_id']; profile = request.user.profile
        try:
            inventory_item = get_object_or_404(UserSeedInventory, id=inventory_id, owner=profile)
            if inventory_item.quantity <= 0: return Response({'error': 'No seeds left.'}, status=status.HTTP_400_BAD_REQUEST)
            inventory_item.quantity -= 1
            if inventory_item.quantity == 0: inventory_item.delete()
            else: inventory_item.save()
            UserPlant.objects.create(owner=profile, seed_type=inventory_item.seed_type)
            game_state = get_game_state_data(profile)
            return Response(game_state, status=status.HTTP_200_OK)
        except UserSeedInventory.DoesNotExist: return Response({'error': 'Seed inventory not found.'}, status=status.HTTP_404_NOT_FOUND)
        except Exception as e: logger.error(f"Plant seed failed: {e}"); return Response({'error': 'An unexpected error occurred.'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

class WaterPlantView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    def post(self, request, *args, **kwargs):
        serializer = WaterPlantSerializer(data=request.data)
        if not serializer.is_valid(): return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        plant_id = serializer.validated_data['plant_id']; profile = request.user.profile
        if profile.water_balance <= 0: return Response({'error': 'Not enough water.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            plant = get_object_or_404(UserPlant, id=plant_id, owner=profile)

            # Gunakan fungsi water() dari model
            success, message = plant.water()

            if success:
                profile.water_balance -= 1; profile.save()
                logger.info(f"User {profile.wallet_address} menyiram tanaman {plant_id}. Pesan: {message}")
                game_state = get_game_state_data(profile)
                return Response(game_state, status=status.HTTP_200_OK)
            else:
                logger.warning(f"Gagal menyiram tanaman {plant_id} untuk user {profile.wallet_address}. Alasan: {message}")
                return Response({'error': message}, status=status.HTTP_400_BAD_REQUEST)

        except UserPlant.DoesNotExist: return Response({'error': 'Plant not found.'}, status=status.HTTP_404_NOT_FOUND)
        except Exception as e: logger.error(f"Water plant failed: {e}"); return Response({'error': 'An unexpected error occurred.'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

class HarvestPlantView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    def post(self, request, *args, **kwargs):
        serializer = HarvestPlantSerializer(data=request.data)
        if not serializer.is_valid(): return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        plant_id = serializer.validated_data['plant_id']; profile = request.user.profile
        try:
            plant = get_object_or_404(UserPlant, id=plant_id, owner=profile)
            if not plant.is_ready_to_harvest: return Response({'error': 'Plant is not ready to harvest.'}, status=status.HTTP_400_BAD_REQUEST)
            token_client = Token(conn=solana_client, pubkey=FAKE_GROW_MINT_ADDRESS, program_id=TOKEN_PROGRAM_ID, payer=REWARD_WALLET_KEYPAIR)
            source_ata = get_associated_token_address(owner=REWARD_WALLET_KEYPAIR.pubkey(), mint=FAKE_GROW_MINT_ADDRESS)
            dest_pubkey = PublicKey.from_string(profile.wallet_address)
            dest_ata = get_associated_token_address(owner=dest_pubkey, mint=FAKE_GROW_MINT_ADDRESS)
            # Ambil reward (sudah 0 desimal)
            amount = int(plant.seed_type.harvest_reward_in_grow)
            try: account_info = token_client.get_account_info(dest_ata)
            except Exception: logger.info(f"Destination ATA {dest_ata} for user {dest_pubkey} not found. Creating it..."); token_client.create_associated_token_account(owner=dest_pubkey, skip_confirmation=False, opts=TxOpts(preflight_commitment="confirmed"))

            # Kirim jumlah (0 desimal)
            tx_sig_resp = token_client.transfer(source=source_ata, dest=dest_ata, owner=REWARD_WALLET_KEYPAIR, amount=amount, opts=TxOpts(skip_confirmation=False, preflight_commitment="confirmed"))
            tx_sig = tx_sig_resp.value
            logger.info(f"Harvest reward sent! User: {profile.wallet_address}, Amount: {amount}, TX: {tx_sig}")
            plant.delete()
            game_state = get_game_state_data(profile)
            return Response(game_state, status=status.HTTP_200_OK)
        except UserPlant.DoesNotExist: return Response({'error': 'Plant not found.'}, status=status.HTTP_404_NOT_FOUND)
        except Exception as e:
            logger.error(f"Harvest failed: {e}")
            if "insufficient" in str(e).lower(): return Response({'error': 'Reward pool is empty. Please notify developer.'}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
            return Response({'error': f"Harvest failed: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
