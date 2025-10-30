// src/components/PlantBed.jsx - PERBAIKAN LOGIKA DOUBLE-CLICK HARVEST

import React, { useState, useEffect } from 'react';
import apiClient from '../api';
import '../App.css'; // Memuat style

// Import gambar tanaman
import normalImg0 from '../assets/normal_0.png';
import normalImg1 from '../assets/normal_1.png';
import normalImg2 from '../assets/normal_2.png';
import normalImg3 from '../assets/normal_3.png';
import normalImg4 from '../assets/normal_4.png';
import rareImg0 from '../assets/rare_0.png';
import rareImg1 from '../assets/rare_1.png';
import rareImg2 from '../assets/rare_2.png';
import rareImg3 from '../assets/rare_3.png';
import rareImg4 from '../assets/rare_4.png';
import epicImg0 from '../assets/epic_0.png';
import epicImg1 from '../assets/epic_1.png';
import epicImg2 from '../assets/epic_2.png';
import epicImg3 from '../assets/epic_3.png';
import epicImg4 from '../assets/epic_4.png';

// MAP GAMBAR BARU (Menggunakan Array)
const plantImageMap = {
  'Normal': [normalImg0, normalImg1, normalImg2, normalImg3, normalImg4],
  'Rare': [rareImg0, rareImg1, rareImg2, rareImg3, rareImg4],
  'Epic': [epicImg0, epicImg1, epicImg2, epicImg3, epicImg4]
};

// HELPER GAMBAR BARU (Menerima level)
const getPlantImage = (seedName, waterLevel) => {
  const images = plantImageMap[seedName];
  if (!images) { return normalImg0; } // Fallback
  const index = Math.min(waterLevel, 4); // Batasi index maksimal di 4
  return images[index] || images[0]; // Fallback
};

// Helper untuk format waktu (HH:MM:SS)
const formatTime = (totalSeconds) => {
  if (totalSeconds <= 0) return "0:00:00";
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = Math.floor(totalSeconds % 60);
  return `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
};

function PlantBed({ plants, updateGameState, waterBalance, showHarvestSuccess }) {
  const [loadingId, setLoadingId] = useState(null);
  const [error, setError] = useState(null);
  const [cooldownTimers, setCooldownTimers] = useState({});

  // === EFEK TIMER (Tidak Berubah) ===
  useEffect(() => {
    const intervalId = setInterval(() => {
      const now = new Date();
      const updatedTimers = {};
      let needsStateUpdate = false;

      plants.forEach(plant => {
        if (!plant.is_ready_to_harvest && plant.last_watered_at) {
          const lastWateredDate = new Date(plant.last_watered_at);
          const cooldownMinutes = plant.seed_type.cooldown_minutes || 1;
          const cooldownEnd = new Date(lastWateredDate.getTime() + cooldownMinutes * 60 * 1000);
          const remainingSeconds = Math.max(0, Math.floor((cooldownEnd - now) / 1000));

          if (remainingSeconds !== (cooldownTimers[plant.id] || 0)) {
              updatedTimers[plant.id] = remainingSeconds;
              needsStateUpdate = true;
          } else {
             updatedTimers[plant.id] = cooldownTimers[plant.id];
          }
        } else {
           if (cooldownTimers[plant.id] !== 0) {
               updatedTimers[plant.id] = 0;
               needsStateUpdate = true;
           } else {
               updatedTimers[plant.id] = 0;
           }
        }
      });

      if (needsStateUpdate) {
         setCooldownTimers(currentTimers => ({ ...currentTimers, ...updatedTimers }));
      }
    }, 1000);

    return () => clearInterval(intervalId);
  }, [plants, cooldownTimers]);
  // === AKHIR EFEK TIMER ===


  // === LOGIKA AKSI ===
  const handleWater = async (plantId) => {
    setLoadingId(plantId); setError(null);
    try { 
      const response = await apiClient.post('/game/water/', { plant_id: plantId }); 
      updateGameState(response.data); 
    }
    catch (err) { 
      const errorMessage = err.response?.data?.error || 'Gagal menyiram';
      if (!errorMessage.includes("Cooldown aktif")) { 
          setError(errorMessage); 
      }
    }
    finally { setLoadingId(null); }
  };

  const handleHarvest = async (plantId, seedName) => {
    setLoadingId(plantId); // 1. Set loading (tombol nonaktif)
    setError(null);
    try {
      const response = await apiClient.post('/game/harvest/', { plant_id: plantId });
      updateGameState(response.data); // 2. Update state (akan menghapus tanaman)
      showHarvestSuccess(seedName); // 3. Tampilkan modal
      // 4. JANGAN panggil setLoadingId(null) di sini.
      // Biarkan tombol nonaktif. Tombol akan hilang saat komponen re-render.
    } catch (err) { 
      setError(err.response?.data?.error || 'Gagal panen');
      // --- PERBAIKAN DI SINI ---
      // 5. HANYA re-enable tombol jika panen GAGAL
      setLoadingId(null); 
      // --- AKHIR PERBAIKAN ---
    }
    // 6. Hapus 'finally' block atau biarkan kosong
    // finally { setLoadingId(null); } // <--- BARIS INI YANG DIHAPUS/DIPINDAH
  };
  // === AKHIR LOGIKA AKSI ===

  return (
    <div className="plant-bed-container">
      {error && <p className="error-message">{error}</p>}

      {/* Tampilan jika tidak ada tanaman */}
      {plants.length === 0 && (
         <div className="empty-state">
             <img src={normalImg0} alt="No plants" style={{ width: '150px', height: '150px', objectFit: 'contain', opacity: 0.5 }}/>
             <p>Your garden is empty. Plant a seed from your Inventory!</p>
         </div>
      )}

      {/* Tampilkan HANYA tanaman pertama */}
      {plants.length > 0 && plants.slice(0, 1).map(plant => {
          const maxWater = 5;
          const currentWaterLevel = Math.min(plant.water_level, maxWater);
          const progressPercent = (currentWaterLevel / maxWater) * 100;
          const remainingCooldown = cooldownTimers[plant.id] || 0;
          const isOnCooldown = remainingCooldown > 0;

          return (
            <div key={plant.id} className="plant-display-card single">
              <img
                src={getPlantImage(plant.seed_type.name, currentWaterLevel)}
                alt={plant.seed_type.name}
                className="plant-image"
              />
              <p className="plant-class-text">Class: {plant.seed_type.name}</p>
              
              {!plant.is_ready_to_harvest && (
                <div className="plant-progress-bar-label">
                  Siram: {currentWaterLevel} / {maxWater} 💧
                </div>
              )}
              
              <div className="plant-progress-bar-outline pdf-style">
                <div
                  className="plant-progress-bar-fill pdf-style"
                  style={{ width: `${progressPercent}%` }}
                ></div>
              </div>

              {/* Tombol Aksi */}
              {plant.is_ready_to_harvest ? (
                <button
                  className="plant-action-btn harvest"
                  onClick={() => handleHarvest(plant.id, plant.seed_type.name)}
                  disabled={loadingId === plant.id}
                >
                  {loadingId === plant.id ? 'Harvesting...' : 'HARVEST'}
                </button>
              ) : isOnCooldown ? (
                <button className="water-plant-button pdf-style" disabled={true}>
                  Cooldown: {formatTime(remainingCooldown)}
                </button>
              ) : (
                <button
                  className="water-plant-button pdf-style"
                  onClick={() => handleWater(plant.id)}
                  disabled={loadingId === plant.id || waterBalance <= 0}
                >
                  {loadingId === plant.id ? 'Watering...' : `WATER THE PLANT (💧)`}
                </button>
              )}
               {!plant.is_ready_to_harvest && !isOnCooldown && waterBalance <= 0 && ( <p className="no-water-error">No droplets left!</p> )}
            </div>
          );
        })}
    </div>
  );
}

export default PlantBed;
