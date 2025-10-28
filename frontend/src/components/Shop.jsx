// src/components/Shop.jsx (BARU - Non Modal)

import React from 'react';
import '../App.css'; // Memuat style

// Import gambar bibit (jika belum ada di App.jsx, tapi sebaiknya sudah)
import plantImg1 from '../assets/plant_level_1.png';
import plantImg2 from '../assets/plant_level_2.png';
import plantImg3 from '../assets/plant_level_3.png';

// Mapping gambar (bisa juga dipindah ke file config terpisah)
const imageMap = {
  1: plantImg1,
  2: plantImg2,
  3: plantImg3,
};

function Shop({ handleBuy, buyLoading, buyError, seedPrices, waterCost, waterBuyAmount }) {

  return (
    // Gunakan styling modal-content tapi tanpa backdrop
    <div className="modal-content shop-non-modal">
      <h3>🏪 Toko</h3>
      {buyError && <p className="error-message">{buyError}</p>}

      {/* Opsi Beli Air */}
      <div className="shop-card">
         <h4>Tetesan Air 💧</h4>
         <p>Harga: {waterCost.toString()} $GROW per {waterBuyAmount} Tetes</p>
         <button
            className="shop-buy-btn" // Gunakan class yang sama
            onClick={() => handleBuy('water', 0, waterCost, waterBuyAmount)}
            disabled={buyLoading}
         >
           {buyLoading ? '...' : `Beli ${waterBuyAmount} Air`}
         </button>
      </div>

      <hr style={{ margin: '1.5rem 0', borderColor: '#eee' }} />

      {/* Opsi Beli Bibit */}
      <div className="shop-grid">
        {Object.values(seedPrices).map(seed => (
          <div key={seed.itemId} className="shop-card">
            <img src={imageMap[seed.itemId] || plantImg1} alt={seed.name} />
            <h4>Bibit {seed.name}</h4>
            <p>Harga: {seed.price.toString()} $GROW</p>
            <p>{seed.desc}</p>
            <button
              className="shop-buy-btn"
              onClick={() => handleBuy('seed', seed.itemId, seed.price, 1)}
              disabled={buyLoading}
            >
              {buyLoading ? '...' : 'Beli 1 Bibit'}
            </button>
          </div>
        ))}
      </div>
       <p className="pump-link" style={{marginTop: '1rem', textAlign: 'center'}}>Butuh $GROW? Beli di <a href="https://pump.fun" target="_blank" rel="noopener noreferrer">pump.fun</a></p>
    </div>
  );
}
export default Shop;
