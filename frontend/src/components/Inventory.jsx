// src/components/Inventory.jsx - MENAMPILKAN GAMBAR TUNAS

import React, { useState } from 'react';
import apiClient from '../api';
import '../App.css'; // Memuat style

// --- PERBAIKAN: Impor gambar TUNAS (level 0) ---
import plantImg1 from '../assets/normal_0.png'; // Tunas normal
import plantImg2 from '../assets/rare_0.png';   // Tunas rare
import plantImg3 from '../assets/epic_0.png';   // Tunas epic
// ------------------------------------

// Map ini sekarang menunjuk ke gambar tunas
const plantImageMap = {
  'Normal': plantImg1,
  'Rare': plantImg2,
  'Epic': plantImg3,
};
const getPlantImage = (seedName) => plantImageMap[seedName] || plantImg1;
// ------------------------------------

function Inventory({ inventory, updateGameState, isPlantActive }) {
  const [loadingId, setLoadingId] = useState(null);
  const [error, setError] = useState(null);

  // === LOGIKA AKSI (Logika 1 Tanaman) ===
  const handlePlant = async (inventoryId) => {
    if (isPlantActive) {
        setError("You can only grow 1 plant at a time. Harvest your current plant first.");
        return;
    }
    setLoadingId(inventoryId); setError(null);
    try { 
      const response = await apiClient.post('/game/plant/', { inventory_id: inventoryId }); 
      updateGameState(response.data); 
    }
    catch (err) { setError(err.response?.data?.error || 'Failed to plant.'); }
    finally { setLoadingId(null); }
  };
  // === AKHIR LOGIKA AKSI ===

  return (
    <div className="inventory-container modal-inventory">
      {error && <p className="error-message">{error}</p>}

      <div className="inventory-display-grid">
        {inventory.map(item => (
          <div key={item.id} className="inventory-display-card">
            {/* JSX ini sekarang menggunakan getPlantImage yang merujuk ke gambar tunas */}
            <img src={getPlantImage(item.seed_type.name)} alt={item.seed_type.name} className="inventory-seed-image"/>
            <p className="inventory-seed-name">Seed: {item.seed_type.name}</p>
            <p className="inventory-seed-quantity">Qty: x{item.quantity}</p>
            <button
              className="plant-seed-button pdf-style"
              onClick={() => handlePlant(item.id)}
              disabled={loadingId === item.id || isPlantActive}
              title={isPlantActive ? "Harvest your current plant before planting another" : ""}
            >
              {loadingId === item.id ? 'Planting...' : 'PLANT SEED'}
            </button>
            {isPlantActive && <p style={{ fontSize: '0.75rem', color: '#ffcc80', marginTop: '5px' }}>Garden Full</p>}
          </div>
        ))}
      </div>
       {/* Pesan jika inventaris kosong */}
       {inventory.length === 0 && !error && (
            <p style={{textAlign: 'center', color: '#555', marginTop: '1rem'}}>
                Your seed inventory is empty. Buy seeds from the Seeds Store!
            </p>
       )}
    </div>
  );
}

export default Inventory;
