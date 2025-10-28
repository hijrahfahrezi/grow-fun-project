// src/components/Inventory.jsx

import React, { useState } from 'react';
import apiClient from '../api';
import '../App.css'; // Memuat style

// Import gambar tanaman lagi untuk merepresentasikan bibit
import plantImg1 from '../assets/plant_level_1.png';
import plantImg2 from '../assets/plant_level_2.png';
import plantImg3 from '../assets/plant_level_3.png';

const plantImageMap = {
  'Normal': plantImg1,
  'Rare': plantImg2,
  'Epic': plantImg3,
};
const getPlantImage = (seedName) => plantImageMap[seedName] || plantImg1;

function Inventory({ inventory, updateGameState }) {
  const [loadingId, setLoadingId] = useState(null);
  const [error, setError] = useState(null);

  const handlePlant = async (inventoryId) => {
    setLoadingId(inventoryId);
    setError(null);
    try {
      const response = await apiClient.post('/game/plant/', { inventory_id: inventoryId });
      updateGameState(response.data);
    } catch (err) {
      setError(err.response?.data?.error || 'Gagal menanam. Mungkin taman sudah penuh?');
    } finally {
      setLoadingId(null);
    }
  };

  return (
    // Pastikan class ini ada di App.css jika berbeda dari kode Anda
    <div className="inventory-container">
      {error && <p className="error-message">{error}</p>}
      {inventory.length === 0 && <p>Anda tidak punya bibit. Beli di Toko!</p>}
      <div className="inventory-grid">
        {inventory.map(item => (
          <div key={item.id} className="inventory-card-game">
            <h4>Bibit {item.seed_type.name}</h4>
            <img src={getPlantImage(item.seed_type.name)} alt={item.seed_type.name} />
            <p>x{item.quantity}</p>
            <button
              className="plant-seed-btn"
              onClick={() => handlePlant(item.id)}
              disabled={loadingId === item.id}
            >
              {loadingId === item.id ? 'Menanam...' : 'Tanam 1'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export default Inventory;
