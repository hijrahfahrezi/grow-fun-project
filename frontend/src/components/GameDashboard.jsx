// src/components/GameDashboard.jsx - Menampilkan PlantBed ATAU Inventory

import React from 'react'; // Hapus useState karena tab dikontrol App
import PlantBed from './PlantBed.jsx';
import Inventory from './Inventory.jsx';
import '../App.css'; // Memuat style utama

// Terima prop 'activeView' dan 'isPlantActive' dari App.jsx
function GameDashboard({ gameState, updateGameState, showHarvestSuccess, activeView, isPlantActive }) {

  return (
    // Hapus div container .game-dashboard, .dashboard-tabs, .dashboard-content
    // Langsung render konten PlantBed atau Inventory berdasarkan activeView
    <>
      {/* Tampilkan Taman (PlantBed) jika activeView='plants' */}
      <div className={`tab-pane ${activeView !== 'plants' ? 'hidden' : ''}`}>
        <PlantBed
          plants={gameState.plants} // Akan selalu array (kosong atau berisi 1)
          updateGameState={updateGameState}
          waterBalance={gameState.profile.water_balance}
          showHarvestSuccess={showHarvestSuccess} // Teruskan prop modal panen
        />
      </div>

      {/* Tampilkan Inventaris jika activeView='inventory' */}
      <div className={`tab-pane ${activeView !== 'inventory' ? 'hidden' : ''}`}>
        <Inventory
          inventory={gameState.inventory}
          updateGameState={updateGameState}
          isPlantActive={isPlantActive} // Kirim status tanaman aktif ke Inventory
        />
      </div>
    </>
  );
}

export default GameDashboard;
