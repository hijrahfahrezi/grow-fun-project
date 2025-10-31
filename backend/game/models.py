# game/models.py
from django.db import models
from django.contrib.auth.models import User
from django.utils import timezone # <-- Impor timezone
from datetime import timedelta   # <-- Impor timedelta

class Profile(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE)
    wallet_address = models.CharField(max_length=44, unique=True, blank=False, null=False)
    water_balance = models.PositiveIntegerField(default=0)
    def __str__(self): return self.wallet_address

class SeedType(models.Model):
    NAME_CHOICES = [ ('Normal', 'Normal'), ('Rare', 'Rare'), ('Epic', 'Epic'), ]
    name = models.CharField(max_length=10, choices=NAME_CHOICES, unique=True)
    # Harga beli (unit terkecil - 0 desimal)
    price_in_grow = models.PositiveBigIntegerField()
    # Reward panen (unit terkecil - 0 desimal)
    harvest_reward_in_grow = models.PositiveBigIntegerField()
    # Cooldown antar siraman dalam menit
    cooldown_minutes = models.PositiveSmallIntegerField(default=5)
    
    def __str__(self): return self.name

class UserPlant(models.Model):
    owner = models.ForeignKey(Profile, on_delete=models.CASCADE, related_name='plants')
    seed_type = models.ForeignKey(SeedType, on_delete=models.PROTECT)
    water_level = models.PositiveSmallIntegerField(default=0)
    is_ready_to_harvest = models.BooleanField(default=False)
    planted_at = models.DateTimeField(auto_now_add=True)
    # Waktu terakhir kali disiram
    last_watered_at = models.DateTimeField(null=True, blank=True)

    def __str__(self): return f"{self.owner.wallet_address}'s {self.seed_type.name} Plant"

    def water(self):
        """
        Mencoba menyiram tanaman, memeriksa cooldown dan status panen.
        Mengembalikan tuple (bool_sukses, pesan_status).
        """
        now = timezone.now()
        cooldown_duration = timedelta(minutes=self.seed_type.cooldown_minutes)

        # 1. Cek apakah sudah siap panen
        if self.is_ready_to_harvest:
            return False, "Tanaman sudah siap panen."

        # 2. Cek apakah level air sudah maksimal (sebelum cek cooldown)
        if self.water_level >= 5:
            self.is_ready_to_harvest = True
            self.save() # Update status jika terlewat
            return False, "Tanaman sudah siap panen (level air maksimal)."

        # 3. Cek apakah ini siraman pertama
        if self.last_watered_at is None:
            self.water_level += 1
            self.last_watered_at = now # Set waktu siram pertama
            if self.water_level == 5:
                self.is_ready_to_harvest = True
            self.save()
            return True, "Siraman pertama berhasil."

        # 4. Cek cooldown jika bukan siraman pertama
        time_since_last_watered = now - self.last_watered_at
        if time_since_last_watered < cooldown_duration:
            remaining_time = cooldown_duration - time_since_last_watered
            remaining_seconds = int(remaining_time.total_seconds()) # Ambil total detik
             # Format sisa waktu (misal: "0:00:35")
            hours = remaining_seconds // 3600
            minutes = (remaining_seconds % 3600) // 60
            seconds = remaining_seconds % 60
            remaining_str = f"{hours}:{minutes:02d}:{seconds:02d}"
            return False, f"Cooldown aktif. Sisa waktu: {remaining_str}"

        # 5. Jika cooldown sudah lewat dan belum level maks
        self.water_level += 1
        self.last_watered_at = now # Update waktu siram terakhir
        if self.water_level == 5:
            self.is_ready_to_harvest = True
        self.save()
        return True, "Berhasil menyiram."


class UserSeedInventory(models.Model):
    owner = models.ForeignKey(Profile, on_delete=models.CASCADE, related_name='seed_inventory')
    seed_type = models.ForeignKey(SeedType, on_delete=models.PROTECT)
    quantity = models.PositiveIntegerField(default=1)
    class Meta: unique_together = ('owner', 'seed_type')
    def __str__(self): return f"{self.owner.wallet_address} - {self.quantity}x {self.seed_type.name}"

# --- MODEL BARU UNTUK MELACAK BURN ---
class GameStats(models.Model):
    """
    Model Singleton (hanya 1 baris, pk=1) untuk melacak statistik global.
    """
    total_grow_spent = models.PositiveBigIntegerField(default=0, help_text="Total GROW spent by all users on seeds and water (in smallest unit)")
    burn_target = models.PositiveBigIntegerField(default=10000000, help_text="Target spend required to trigger next burn (10 Million GROW)")
    burn_amount = models.PositiveBigIntegerField(default=5000000, help_text="Amount to burn when target is reached (5 Million GROW)")

    # --- TAMBAHAN UNTUK REWARD POOL ---
    total_grow_rewarded = models.PositiveBigIntegerField(default=0, help_text="Total GROW paid out as harvest rewards (in smallest unit)")
    reward_pool_limit = models.PositiveBigIntegerField(default=20000000, help_text="Max rewards to pay out from the game (20 Million GROW)")
    # ------------------------------------

    def __str__(self):
        # Diperbarui untuk menampilkan info reward
        return f"Spent: {self.total_grow_spent} / Rewarded: {self.total_grow_rewarded}"

    def save(self, *args, **kwargs):
        # Pastikan hanya ada satu instance (pk=1)
        self.pk = 1
        super(GameStats, self).save(*args, **kwargs)

    def add_spend(self, amount):
        self.total_grow_spent += amount
        self.save()
        return self.check_target()

    def check_target(self):
        """Cek apakah target burn tercapai. Mengembalikan True jika ya."""
        if self.total_grow_spent >= self.burn_target:
            # Lakukan reset progress
            self.total_grow_spent = self.total_grow_spent - self.burn_target # Kurangi target
            self.save()
            return True # Target tercapai!
        return False

    # --- HELPER BARU UNTUK CEK REWARD POOL ---
    @property
    def is_reward_pool_empty(self):
        """Cek apakah batas reward sudah tercapai."""
        return self.total_grow_rewarded >= self.reward_pool_limit
    # ---------------------------------------
# ------------------------------------


# Model SocialTask & UserTaskCompletion tidak digunakan tapi dibiarkan ada
class SocialTask(models.Model):
    title = models.CharField(max_length=255)
    description = models.TextField()
    reward_seed_type = models.ForeignKey(SeedType, on_delete=models.SET_NULL, null=True, blank=True)
    is_active = models.BooleanField(default=True)

class UserTaskCompletion(models.Model):
    owner = models.ForeignKey(Profile, on_delete=models.CASCADE)
    task = models.ForeignKey(SocialTask, on_delete=models.CASCADE)
    is_completed = models.BooleanField(default=False)
    is_reward_claimed = models.BooleanField(default=False)
    proof_link = models.URLField(blank=True, null=True)
