// src/components/PlantBed.jsx - HAPUS ERROR BOX COOLDOWN

import React, { useState, useEffect } from 'react';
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


  // === LOGIKA AKSI (Handle Water & Harvest) ===
  const handleWater = async (plantId) => {
    setLoadingId(plantId); setError(null);
    try {
      const response = await apiClient.post('/game/water/', { plant_id: plantId });
      updateGameState(response.data);
    }
    catch (err) {
      // --- PERBAIKAN DI SINI ---
      const errorMessage = err.response?.data?.error || 'Gagal menyiram';
      // Hanya tampilkan error JIKA BUKAN error cooldown
      if (!errorMessage.includes("Cooldown aktif")) {
          setError(errorMessage);
      }
      // Jika errornya "Cooldown aktif", jangan lakukan apa-apa (setError tidak dipanggil).
      // Timer frontend akan otomatis muncul dan menonaktifkan tombol.
      // --- AKHIR PERBAIKAN ---
    }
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
      {/* Kotak error ini sekarang tidak akan muncul untuk pesan cooldown */}
      {error && <p className="error-message">{error}</p>}

      {/* Tampilan jika tidak ada tanaman */}
      {plants.length === 0 && (
         <div className="empty-state">
             <img src={plantImg1} alt="No plants" style={{ width: '150px', height: '150px', objectFit: 'contain', opacity: 0.5 }}/>
             <p>Your garden is empty. Plant a seed from your Inventory!</p>
         </div>
      )}

      {/* Tampilkan HANYA tanaman pertama */}
      {plants.length > 0 && plants.slice(0, 1).map(plant => {
          const maxWater = 5;
          const progressPercent = (plant.water_level / maxWater) * 100;
          const remainingCooldown = cooldownTimers[plant.id] || 0;
          const isOnCooldown = remainingCooldown > 0;

          return (
            <div key={plant.id} className="plant-display-card single">
              <img
                src={getPlantImage(plant.seed_type.name)}
                alt={plant.seed_type.name}
                className="plant-image"
              />
              <p className="plant-class-text">Class: {plant.seed_type.name}</p>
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
