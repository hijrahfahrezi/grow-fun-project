// src/components/PlantBed.jsx - DENGAN TIMER COOLDOWN

import React, { useState, useEffect } from 'react'; // Tambah useEffect
import apiClient from '../api';
import '../App.css'; // Memuat style

// Import gambar tanaman
import plantImg1 from '../assets/plant_level_1.png';
import plantImg2 from '../assets/plant_level_2.png';
import plantImg3 from '../assets/plant_level_3.png';

const plantImageMap = {
  'Normal': plantImg1,
  'Rare': plantImg2,
  'Epic': plantImg3,
};
const getPlantImage = (seedName) => plantImageMap[seedName] || plantImg1;

// Helper untuk format waktu (HH:MM:SS)
const formatTime = (totalSeconds) => {
  if (totalSeconds <= 0) return "0:00:00";
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = Math.floor(totalSeconds % 60);
  // PadStart memastikan format selalu 2 digit (misal 05 bukan 5)
  return `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
};

function PlantBed({ plants, updateGameState, waterBalance, showHarvestSuccess }) {
  const [loadingId, setLoadingId] = useState(null);
  const [error, setError] = useState(null);
  // State untuk menyimpan sisa waktu cooldown per tanaman { plantId: remainingSeconds }
  const [cooldownTimers, setCooldownTimers] = useState({});

  // === EFEK UNTUK MENGHITUNG MUNDUR TIMER ===
  useEffect(() => {
    // Jalankan interval setiap detik
    const intervalId = setInterval(() => {
      const now = new Date();
      const updatedTimers = {};
      let needsStateUpdate = false; // Flag jika state perlu diupdate

      // Iterasi melalui setiap tanaman yang ada
      plants.forEach(plant => {
        // Hanya proses tanaman yang belum siap panen DAN sudah pernah disiram
        if (!plant.is_ready_to_harvest && plant.last_watered_at) {
          const lastWateredDate = new Date(plant.last_watered_at);
          // Ambil cooldown dari data seed_type, default 1 menit jika tidak ada
          const cooldownMinutes = plant.seed_type.cooldown_minutes || 1;
          // Hitung waktu kapan cooldown selesai
          const cooldownEnd = new Date(lastWateredDate.getTime() + cooldownMinutes * 60 * 1000);
          // Hitung sisa detik, pastikan minimal 0
          const remainingSeconds = Math.max(0, Math.floor((cooldownEnd - now) / 1000));

          // Cek apakah nilai timer berubah dari state sebelumnya
          if (remainingSeconds !== (cooldownTimers[plant.id] || 0)) {
              updatedTimers[plant.id] = remainingSeconds;
              needsStateUpdate = true; // Tandai bahwa state perlu diupdate
          } else {
             // Jika tidak berubah, pertahankan nilai lama agar tidak re-render
             updatedTimers[plant.id] = cooldownTimers[plant.id];
          }
        } else {
           // Jika siap panen atau belum pernah disiram, pastikan timer 0
           if (cooldownTimers[plant.id] !== 0) {
               updatedTimers[plant.id] = 0;
               needsStateUpdate = true;
           } else {
               updatedTimers[plant.id] = 0; // Pertahankan 0
           }
        }
      });

      // Hanya update state jika ada perubahan nilai timer
      if (needsStateUpdate) {
         // Gunakan callback function untuk update state berdasarkan state sebelumnya
         setCooldownTimers(currentTimers => ({ ...currentTimers, ...updatedTimers }));
      }

    }, 1000); // Interval 1 detik

    // Fungsi cleanup: Hentikan interval saat komponen dibongkar (unmount)
    // atau saat daftar `plants` berubah (untuk memulai ulang perhitungan)
    return () => clearInterval(intervalId);
  }, [plants, cooldownTimers]); // Tambahkan cooldownTimers sbg dependensi utk re-run effect jika state berubah
  // === AKHIR EFEK TIMER ===


  // === LOGIKA AKSI (Handle Water & Harvest) ===
  const handleWater = async (plantId) => {
    setLoadingId(plantId); setError(null);
    try { const response = await apiClient.post('/game/water/', { plant_id: plantId }); updateGameState(response.data); }
    catch (err) { setError(err.response?.data?.error || 'Gagal menyiram'); }
    finally { setLoadingId(null); }
  };

  const handleHarvest = async (plantId, seedName) => {
    setLoadingId(plantId); setError(null);
    try {
      const response = await apiClient.post('/game/harvest/', { plant_id: plantId });
      updateGameState(response.data);
      showHarvestSuccess(seedName); // Panggil modal sukses
    } catch (err) { setError(err.response?.data?.error || 'Gagal panen'); }
    finally { setLoadingId(null); }
  };
  // === AKHIR LOGIKA AKSI ===

  return (
    <div className="plant-bed-container">
      {error && <p className="error-message">{error}</p>}
      {plants.length === 0 && <p>Anda belum menanam apapun. Tanam bibit dari inventaris!</p>}

      <div className="plant-grid">
        {plants.map(plant => {
          const maxWater = 5;
          const progressPercent = (plant.water_level / maxWater) * 100;
          // Ambil sisa waktu cooldown dari state
          const remainingCooldown = cooldownTimers[plant.id] || 0;
          const isOnCooldown = remainingCooldown > 0;

          return (
            <div key={plant.id} className="plant-card-game">
              <h4>{plant.seed_type.name}</h4>
              <img src={getPlantImage(plant.seed_type.name)} alt={plant.seed_type.name} />

              <div className="plant-progress-bar-label">
                Siram: {plant.water_level} / {maxWater} 💧
              </div>
              <div className="plant-progress-bar-outline">
                <div className="plant-progress-bar-fill" style={{ width: `${progressPercent}%` }}></div>
              </div>

              {/* Tampilkan Tombol atau Timer */}
              {plant.is_ready_to_harvest ? (
                // Tombol Panen
                <button
                  className="plant-action-btn harvest"
                  onClick={() => handleHarvest(plant.id, plant.seed_type.name)}
                  disabled={loadingId === plant.id}
                >
                  {loadingId === plant.id ? 'Memanen...' : 'PANEN'}
                </button>
              ) : isOnCooldown ? (
                // Tampilkan Timer Cooldown
                <button className="plant-action-btn water" disabled={true} style={{backgroundColor: '#aaa', cursor: 'default'}}> {/* Buat tombol abu-abu & non-interaktif */}
                  Cooldown: {formatTime(remainingCooldown)}
                </button>
              ) : (
                // Tombol Siram (jika tidak cooldown & belum siap panen)
                <button
                  className="plant-action-btn water"
                  onClick={() => handleWater(plant.id)}
                  disabled={loadingId === plant.id || waterBalance <= 0}
                >
                  {loadingId === plant.id ? 'Menyiram...' : 'Siram (1 💧)'}
                </button>
              )}
              {/* Tampilkan pesan jika air tidak cukup saat TIDAK cooldown */}
              {!plant.is_ready_to_harvest && !isOnCooldown && waterBalance <= 0 && (
                  <p style={{fontSize: '0.8rem', color: 'orange', marginTop: '5px', marginBottom: '0'}}>Air tidak cukup!</p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default PlantBed;
