// src/components/Inventory.jsx - HAPUS TEKS KOSONG + LOGIKA TOMBOL TANAM

import React, { useState } from 'react';
import apiClient from '../api';
import '../App.css'; // Memuat style

// Import gambar
import plantImg1 from '../assets/plant_level_1.png';
import plantImg2 from '../assets/plant_level_2.png';
import plantImg3 from '../assets/plant_level_3.png';

const plantImageMap = {
  'Normal': plantImg1,
  'Rare': plantImg2,
  'Epic': plantImg3,
};
const getPlantImage = (seedName) => plantImageMap[seedName] || plantImg1;

// Terima prop 'isPlantActive'
function Inventory({ inventory, updateGameState, isPlantActive }) {
  const [loadingId, setLoadingId] = useState(null);
  const [error, setError] = useState(null);

  // === LOGIKA AKSI ===
  const handlePlant = async (inventoryId) => {
    // Cek lagi di sini untuk mencegah double click
    if (isPlantActive) {
        setError("You can only grow 1 plant at a time. Harvest your current plant first.");
        return;
    }
    setLoadingId(inventoryId); setError(null);
    try {
      const response = await apiClient.post('/game/plant/', { inventory_id: inventoryId });
      updateGameState(response.data);
      // Optional: Tutup modal inventory jika berhasil menanam?
      // Jika Inventory ada di dalam modal, Anda perlu prop untuk menutupnya
      // contoh: closeInventoryModal();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to plant.');
    } finally {
      setLoadingId(null);
    }
  };
  // === AKHIR LOGIKA AKSI ===

  return (
    // Class container untuk modal inventory
    <div className="inventory-container modal-inventory">
      {error && <p className="error-message">{error}</p>}

      {/* Grid Inventaris */}
      <div className="inventory-display-grid">
        {inventory.map(item => (
          <div key={item.id} className="inventory-display-card">
            <img
              src={getPlantImage(item.seed_type.name)}
              alt={item.seed_type.name}
              className="inventory-seed-image"
            />
            <p className="inventory-seed-name">Seed: {item.seed_type.name}</p>
            <p className="inventory-seed-quantity">Qty: x{item.quantity}</p>

            {/* Tombol Tanam */}
            <button
              className="plant-seed-button pdf-style"
              onClick={() => handlePlant(item.id)}
              // Nonaktifkan jika sedang loading ATAU jika ada tanaman aktif
              disabled={loadingId === item.id || isPlantActive}
              // Beri tooltip jika disabled karena tanaman aktif
              title={isPlantActive ? "Harvest your current plant before planting another" : ""}
            >
              {loadingId === item.id ? 'Planting...' : 'PLANT SEED'}
            </button>
            {/* Tampilkan pesan jika tombol dinonaktifkan karena ada tanaman */}
            {isPlantActive && <p style={{ fontSize: '0.75rem', color: '#ffcc80', marginTop: '5px' }}>Garden Full</p>}
          </div>
        ))}
      </div>
       {/* Tampilkan pesan jika inventaris kosong */}
       {inventory.length === 0 && !error && (
            <p style={{textAlign: 'center', color: '#555', marginTop: '1rem'}}>
                Your seed inventory is empty. Buy seeds from the Seeds Store!
            </p>
       )}
    </div>
  );
}

export default Inventory;
