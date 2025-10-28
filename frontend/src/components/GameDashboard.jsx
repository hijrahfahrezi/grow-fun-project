// src/components/GameDashboard.jsx

import React, { useState } from 'react';
import PlantBed from './PlantBed.jsx';
import Inventory from './Inventory.jsx';
import '../App.css';

function GameDashboard({ gameState, updateGameState }) { // Hapus showHarvestSuccess
  const [activeTab, setActiveTab] = useState('taman');

  return (
    <div className="game-dashboard">

      <div className="dashboard-tabs">
        <button
          className={`dashboard-tab-btn ${activeTab === 'taman' ? 'active' : ''}`}
          onClick={() => setActiveTab('taman')}
        >
          Taman Anda
        </button>
        <button
          className={`dashboard-tab-btn ${activeTab === 'inventaris' ? 'active' : ''}`}
          onClick={() => setActiveTab('inventaris')}
        >
          Inventaris Bibit
        </button>
      </div>

      <div className="dashboard-content">
        <div className={`tab-pane ${activeTab !== 'taman' ? 'hidden' : ''}`}>
          <PlantBed
            plants={gameState.plants}
            updateGameState={updateGameState}
            waterBalance={gameState.profile.water_balance}
            // Hapus prop showHarvestSuccess
          />
        </div>
        <div className={`tab-pane ${activeTab !== 'inventaris' ? 'hidden' : ''}`}>
          <Inventory
            inventory={gameState.inventory}
            updateGameState={updateGameState}
          />
        </div>
      </div>
    </div>
  );
}

export default GameDashboard;
