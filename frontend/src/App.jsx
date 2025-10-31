// src/App.jsx - MODIFIKASI: Menambahkan Token Lock/Barrier

import React, { useState, useEffect, useCallback } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui';
import { PublicKey, Transaction } from '@solana/web3.js';
import { getOrCreateAssociatedTokenAccount, createTransferInstruction, getAssociatedTokenAddress } from '@solana/spl-token';
import apiClient from './api';
import bs58 from 'bs58';
import './App.css';

// Import komponen game
import PlantBed from './components/PlantBed.jsx';
import Inventory from './components/Inventory.jsx';

// Import aset gambar
import logo from './assets/logo.png';
import plantImg1 from './assets/normal_4.png';
import plantImg2 from './assets/rare_4.png';
import plantImg3 from './assets/epic_4.png';
import harvestMascot from './assets/maskot_panen.png';

// Baca ENV Vars
const GROW_TOKEN_MINT_ADDRESS = import.meta.env.VITE_GROW_TOKEN_MINT_ADDRESS;
const DEV_WALLET_ADDRESS = import.meta.env.VITE_DEV_WALLET_ADDRESS;
const DECIMALS = 0; // 0 Desimal

// Harga Air
const WATER_PRICE_PER_UNIT = 5000;

// Harga Bibit
const SEED_PRICES = {
  1: { name: 'Normal', price: 50000,  reward: 100000, itemId: 1, img: plantImg1, desc: "Standard harvest yield." },
  2: { name: 'Rare',   price: 100000, reward: 200000, itemId: 2, img: plantImg2, desc: "Higher harvest yield." },
  3: { name: 'Epic',   price: 200000, reward: 400000, itemId: 3, img: plantImg3, desc: "Highest harvest yield." },
};

// --- TAMBAHAN: Persyaratan Saldo untuk Beli Bibit ---
const SEED_REQUIREMENTS = {
  1: 1000000,  // Normal: 1 Juta $GROW
  2: 5000000,  // Rare: 5 Juta $GROW
  3: 10000000, // Epic: 10 Juta $GROW
};
// ----------------------------------------------------

const LOGIN_MESSAGE = "Sign this message to log in to grow.fun.";

function App() {
  const { connected, publicKey, signMessage, sendTransaction, select, wallet, connecting } = useWallet();
  const { connection } = useConnection();

  // State aplikasi
  const [gameState, setGameState] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loginError, setLoginError] = useState(null);
  const [buyLoading, setBuyLoading] = useState(false);
  const [buyError, setBuyError] = useState(null);
  const [growBalance, setGrowBalance] = useState(0);
  const [showShop, setShowShop] = useState(false);
  const [showWater, setShowWater] = useState(false);
  const [showHarvest, setShowHarvest] = useState(false);
  const [harvestedSeedName, setHarvestedSeedName] = useState("");
  const [buyWaterAmount, setBuyWaterAmount] = useState(1);
  const [showInventory, setShowInventory] = useState(false);
  
  // State Burn Progress
  const [burnProgress, setBurnProgress] = useState({ total_grow_spent: 0, burn_target: 10000000 });

  // === FUNGSI Fetch Saldo GROW ===
  const fetchGrowBalance = useCallback(async () => {
    if (!connected || !publicKey || !connection || !GROW_TOKEN_MINT_ADDRESS) {
      setGrowBalance(0);
      return;
    }
    try {
      const growMint = new PublicKey(GROW_TOKEN_MINT_ADDRESS);
      const userAtaAddress = await getAssociatedTokenAddress(growMint, publicKey);
      const balanceResponse = await connection.getTokenAccountBalance(userAtaAddress, 'confirmed');
      const balance = parseInt(balanceResponse.value.amount, 10);
      setGrowBalance(isNaN(balance) ? 0 : balance);
      console.log("Saldo GROW di-fetch:", balance);
    } catch (e) {
      console.warn("Gagal fetch saldo GROW (mungkin akun belum ada):", e.message);
      setGrowBalance(0);
    }
  }, [connected, publicKey, connection]);

  // === FUNGSI Fetch Burn Progress ===
  const fetchBurnProgress = useCallback(async () => {
      try {
          const response = await apiClient.get('/burn-progress/');
          setBurnProgress(response.data);
          console.log("Burn progress fetched:", response.data);
      } catch (e) {
          console.error("Gagal fetch burn progress:", e);
          setBurnProgress({ total_grow_spent: 0, burn_target: 10000000 });
      }
  }, []);

  // === FUNGSI Fetch State Game ===
  const fetchGameState = useCallback(async () => {
    if (!gameState) setLoading(true); setLoginError(null);
    try {
      const response = await apiClient.get('/game/state/');
      setGameState(response.data);
      fetchGrowBalance();
      fetchBurnProgress(); // Panggil saat game state di-load
    }
    catch (err) { console.error("Gagal fetch game state:", err); handleLogout(); }
    finally { if (!gameState) setLoading(false); }
  }, [gameState, fetchGrowBalance, fetchBurnProgress]);

  useEffect(() => {
    const token = localStorage.getItem('access_token');
    if (token && !gameState && connected) {
      fetchGameState();
    }
    if (!token && gameState) { setGameState(null); }
  }, [fetchGameState, connected]);

  // === FUNGSI Login ===
  const handleLogin = async () => {
    if (!connected || !publicKey || !signMessage) { setLoginError("Wallet tidak terkoneksi."); return; }
    setLoading(true); setLoginError(null);
    try {
      const message = new TextEncoder().encode(LOGIN_MESSAGE);
      const signature_uint8array = await signMessage(message);
      const signature_b58 = bs58.encode(signature_uint8array);
      const wallet_address = publicKey.toBase58();
      const response = await apiClient.post('/auth/login/', { wallet_address: wallet_address, signature: signature_b58 });
      const { access, refresh, game_state } = response.data;
      localStorage.setItem('access_token', access); localStorage.setItem('refresh_token', refresh);
      setGameState(game_state);
      fetchGrowBalance();
      fetchBurnProgress(); // Panggil saat login
    } catch (err) {
      console.error("Login Gagal:", err);
      const errMsg = err.response?.data?.error || "Login gagal. Pastikan Anda sign message yang benar.";
      setLoginError(errMsg);
    } finally { setLoading(false); }
  };

  // === FUNGSI Logout ===
  const handleLogout = () => {
    localStorage.removeItem('access_token'); localStorage.removeItem('refresh_token');
    setGameState(null); setLoginError(null); setBuyError(null);
    setGrowBalance(0);
    setBurnProgress({ total_grow_spent: 0, burn_target: 10000000 }); // Reset progress
  };

  // Helper update state (diperbarui untuk refresh saldo & burn)
  const updateGameStateAndBalance = useCallback((newGameState) => {
      setGameState(newGameState);
      setTimeout(() => {
          fetchGrowBalance();
          fetchBurnProgress(); // Panggil di sini juga
      }, 2000); // Jeda 2 detik
  }, [fetchGrowBalance, fetchBurnProgress]);

  // === FUNGSI PEMBELIAN (Dengan Cek Saldo) ===
   const handleBuy = async (itemType, itemId, amountInTokensPerUnit, quantity) => {
    if (!publicKey || !connection) { setBuyError('Wallet atau koneksi tidak siap.'); return; }
    if (!GROW_TOKEN_MINT_ADDRESS || !DEV_WALLET_ADDRESS) { setBuyError("Konfigurasi ENV (VITE_...) belum di-set di file .env"); return; }
    if (quantity < 1) { setBuyError("Jumlah pembelian tidak valid."); return; }

    setBuyLoading(true);
    setBuyError(null);

    try {
      const growMint = new PublicKey(GROW_TOKEN_MINT_ADDRESS);
      const devWallet = new PublicKey(DEV_WALLET_ADDRESS);

      const totalCostInTokens = amountInTokensPerUnit * quantity;
      const amountInSmallestUnit = totalCostInTokens; // 0 Desimal

      // --- Pengecekan Saldo ---
      console.log(`Memeriksa saldo untuk membayar ${totalCostInTokens} GROW (${amountInSmallestUnit} unit)...`);
      let userAtaAddress;
      try {
          userAtaAddress = await getAssociatedTokenAddress(growMint, publicKey);
          const balanceResponse = await connection.getTokenAccountBalance(userAtaAddress);
          const userBalanceSmallestUnit = parseInt(balanceResponse.value.amount, 10);

          console.log(`Saldo user: ${userBalanceSmallestUnit} unit.`);
          if (userBalanceSmallestUnit < amountInSmallestUnit) {
              console.warn("Saldo GROW tidak cukup.");
              setBuyError(`Saldo GROW tidak cukup. Dibutuhkan: ${totalCostInTokens.toString()} GROW.`);
              setBuyLoading(false); return;
          }
      } catch (e) {
          if (e.message.includes("could not find account")) {
             console.warn("User belum punya Akun Token GROW, saldo dianggap 0.");
              if (amountInSmallestUnit > 0) {
                  setBuyError(`Saldo GROW tidak cukup. Dibutuhkan: ${totalCostInTokens.toString()} GROW.`);
                  setBuyLoading(false); return;
              }
          } else {
             console.error("Gagal mendapatkan saldo token:", e);
             setBuyError("Gagal memeriksa saldo token."); setBuyLoading(false); return;
          }
      }
      // --- Akhir Pengecekan Saldo ---

      const fromAta = await getOrCreateAssociatedTokenAccount(connection, publicKey, growMint, publicKey);
      const toAta = await getOrCreateAssociatedTokenAccount(connection, publicKey, growMint, devWallet);

      const transferInstruction = createTransferInstruction(fromAta.address, toAta.address, publicKey, BigInt(amountInSmallestUnit));
      const transaction = new Transaction().add(transferInstruction);
      transaction.feePayer = publicKey; transaction.recentBlockhash = (await connection.getLatestBlockhash()).blockhash;
      const signature = await sendTransaction(transaction, connection);
      await connection.confirmTransaction(signature, 'confirmed');

      const response = await apiClient.post('/shop/verify-purchase/', { transaction_signature: signature, item_type: itemType, item_id: itemId, quantity: quantity });
      
      updateGameStateAndBalance(response.data); // Gunakan fungsi update baru

      if (itemType === 'water') {
        setShowWater(false);
        setBuyWaterAmount(1); // Reset jumlah beli air
      } else {
        setShowShop(false);
      }

    } catch (err) {
      console.error('Pembelian Gagal:', err);
      let errMsg = err.message || 'Pembelian gagal.';
      if (err.response?.data?.error) {
         if (err.response.data.error.includes("not confirmed or found")) { errMsg = "Verifikasi transaksi gagal. Coba lagi beberapa saat."; }
         else { errMsg = `Error: ${err.response.data.error}`; }
      } else if (err.name === 'WalletSendTransactionError' || err.name === 'WalletSignTransactionError') { errMsg = 'Transaksi dibatalkan atau gagal dikirim.'; }
      else if (errMsg.includes('Transaction simulation failed')) { errMsg = 'Simulasi transaksi gagal. Cek saldo SOL Anda atau coba lagi.';}
      else if (errMsg.includes('failed to send transaction') || errMsg.includes('Network request failed')) { errMsg = 'Gagal mengirim transaksi. Periksa koneksi internet atau RPC.';}
      setBuyError(errMsg);
    } finally { setBuyLoading(false); }
  };


  // === PERBAIKAN FUNGSI MODAL PANEN ===
  const showHarvestSuccess = (seedName) => {
    setHarvestedSeedName(seedName);
    setShowHarvest(true);
    // HANYA refresh saldo, jangan panggil updateGameStateAndBalance
    setTimeout(() => fetchGrowBalance(), 2000); // Jeda 2 detik
  };
  // === AKHIR PERBAIKAN ===

  // === FUNGSI Tombol Landing Page ===
   const handleGrowBagClick = useCallback(async () => {
    console.log("handleGrowBagClick dipanggil!"); console.log("Status connected:", connected); console.log("Objek wallet:", wallet);
    setLoginError(null);
    if (!connected && !connecting) {
        console.log("Belum connect, mencoba membuka modal wallet...");
        try {
            if (wallet && wallet.adapter && typeof wallet.adapter.connect === 'function') {
                console.log("Wallet sudah dipilih, mencoba connect..."); await wallet.adapter.connect();
            } else if (typeof select === 'function') {
                 console.log("Wallet belum dipilih, mencoba select()..."); select();
            } else {
                 console.error("Fungsi connect/select tidak tersedia."); setLoginError("Tidak dapat memicu koneksi wallet. Gunakan tombol di header.");
            }
        } catch (error) {
            console.error("Error saat mencoba connect/select wallet:", error);
            if (error.name === 'WalletConnectionError' || error.name === 'WalletConnectError' || error.name === 'WalletWindowBlockedError' || error.name === 'WalletWindowClosedError') { setLoginError('Koneksi wallet dibatalkan atau gagal.'); }
            else { setLoginError('Gagal menghubungkan wallet. Coba lagi atau gunakan tombol di header.'); }
        }
    } else if (connected && !gameState) { console.log("Sudah connect, mencoba login..."); handleLogin(); }
    else if (connecting) { console.log("Sedang proses connecting..."); }
    else { console.log("Sudah connect dan login."); }
  }, [connected, connecting, wallet, select, handleLogin]);

  // Cek apakah ada tanaman aktif
  const isPlantActive = gameState?.plants?.length > 0;

  // === RENDER TAMPILAN ===
  if (loading && !gameState && connected) {
     return ( <div className="App loading-screen"><p>Loading Game Data...</p></div> )
  }

  // Tampilan Landing Page (Belum Connect / Belum Login)
  if (!connected || !gameState) {
    const buttonText = connecting ? 'Connecting...' : (!connected ? "I'M READY TO GROW MY BAG" : (loading ? 'Logging in...' : "I'M READY TO GROW MY BAG"));
    const isButtonDisabled = connecting || (connected && loading);
    return (
      <div className="App landing-page">
         <header className="landing-header">
            <div className="landing-header-logo"> <img src={logo} alt="Grow Logo" /> <span>GROW.FUN</span> </div>
            {!connected ? (<WalletMultiButton className="landing-connect-btn header-btn"/>) : (<a href="https://pump.fun/" target="_blank" rel="noopener noreferrer" className="landing-buy-btn header-btn"> Buy Grow </a> )}
         </header>
         <div className="landing-content">
             <h1>WELCOME TO GROW.FUN 🌱</h1>
             <p className="landing-subtitle"> $GROW isn't just a memecoin, it's a living ecosystem where <br/> your plants grow and your bags do too. 🌿💧 </p>
             <div className="landing-buttons"> 
                <button onClick={handleGrowBagClick} disabled={isButtonDisabled} className="grow-bag-btn"> 
                    I'M READY TO <span className="highlight-grow">GROW</span> MY BAG
                </button> 
             </div>
             {loginError && <p className="error-message landing-error">{loginError}</p>}
         </div>
      </div>
    );
  }
  
  // Hitung persentase burn
  const burnPercentage = (burnProgress.total_grow_spent / burnProgress.burn_target) * 100;

  // Tampilan Game UI (Sudah Login)
  return (
    <div className="App game-ui">
      {/* Header Game */}
      <header className="game-header">
        <div className="game-header-logo"> <img src={logo} alt="Grow Logo" /> <span>GROW.FUN</span> </div>
        <div className="game-header-stats">
            <span> <img src={logo} alt="$GROW" className="header-token-icon" /> $GROW: {growBalance.toLocaleString()} </span>
            <span>💧 Droplets: {gameState.profile.water_balance}</span>
        </div>
        <div className="game-header-actions"> <button onClick={handleLogout} className="game-logout-btn"> LOGOUT </button> <WalletMultiButton /> </div>
      </header>

      {/* Konten Game */}
      <main className="game-content">
          <aside className="sidebar-store">
              <h4><span className="sidebar-icon">🌱</span> STORE <span className="sidebar-icon">🌱</span></h4>
              <button className={`store-button ${showShop ? 'active' : ''}`} onClick={() => { setShowShop(true); setBuyError(null); }}> SEEDS STORE </button>
              <button className={`store-button ${showWater ? 'active' : ''}`} onClick={() => { setShowWater(true); setBuyError(null); }}> DROPLETS STORE </button>
              <button className={`store-button ${showInventory ? 'active' : ''}`} onClick={() => setShowInventory(true)}> INVENTORY </button>
              
              <div className="burn-progress-container">
                  <h5>BURN EVENT PROGRESS</h5>
                  <div className="burn-progress-bar-outline">
                      <div 
                          className="burn-progress-bar-fill"
                          style={{ width: `${burnPercentage > 100 ? 100 : burnPercentage}%` }}
                      ></div>
                  </div>
                  <p className="burn-progress-text">
                      {burnProgress.total_grow_spent.toLocaleString()} / {burnProgress.burn_target.toLocaleString()}
                  </p>
                  <p className="burn-progress-subtext">
                      (Resets after 5M burn)
                  </p>
              </div>
          </aside>
          <section className="main-game-area">
              <PlantBed
                  plants={gameState.plants}
                  updateGameState={updateGameStateAndBalance}
                  waterBalance={gameState.profile.water_balance}
                  showHarvestSuccess={showHarvestSuccess}
              />
          </section>
      </main>

      {/* --- MODAL (POP-UP) --- */}
      
      {/* Modal: Toko Tanaman */}
      {showShop && (
        <div className="modal-backdrop"> <div className="modal-content">
            <button onClick={() => setShowShop(false)} className="modal-close-btn">X</button>
            <h3>SEEDS STORE</h3>
            {buyError && <p className="error-message">{buyError}</p>}
            <div className="shop-grid">
              {Object.values(SEED_PRICES).map(seed => {
                
                // --- LOGIKA BARU UNTUK KUNCI BIBIT ---
                const requiredAmount = SEED_REQUIREMENTS[seed.itemId] || 0;
                const isLocked = growBalance < requiredAmount;
                // --- AKHIR LOGIKA BARU ---
                
                return (
                <div key={seed.itemId} className={`shop-card ${isLocked ? 'locked' : ''}`}> {/* 1. Tambah class 'locked' */}
                  <img src={seed.img} alt={seed.name} /> 
                  <h4>{seed.name} Seed</h4>
                  <p>Price: {seed.price.toString()} $GROW</p>
                  <p className="shop-reward-text">Reward: {seed.reward.toString()} $GROW</p>
                  
                  {/* 2. Tampilkan deskripsi ATAU pesan terkunci */}
                  {isLocked ? (
                     <p className="shop-requirement-text">
                       (Hold {requiredAmount.toLocaleString()} $GROW to unlock)
                     </p>
                  ) : (
                    <p>{seed.desc}</p>
                  )}

                  {/* 3. Nonaktifkan tombol jika terkunci */}
                  <button 
                    className="shop-buy-btn" 
                    onClick={() => handleBuy('seed', seed.itemId, seed.price, 1)} 
                    disabled={buyLoading || isLocked} 
                  > 
                    {buyLoading ? '...' : (isLocked ? 'Locked' : 'Buy 1 Seed')} 
                  </button>
                </div>
              )})}
            </div>
             <p className="pump-link" style={{marginTop: '1.5rem'}}>Need $GROW? Buy on <a href="https.pump.fun" target="_blank" rel="noopener noreferrer">pump.fun</a></p>
        </div> </div>
      )}

      {/* Modal: Dapatkan Air */}
      {showWater && (
        <div className="modal-backdrop"> <div className="modal-content">
            <button onClick={() => setShowWater(false)} className="modal-close-btn">X</button>
            <h3>DROPLETS STORE</h3>
            {buyError && <p className="error-message">{buyError}</p>}
            <div id="tab-beli-content" className="tab-content">
              <div className="buy-water-content">
                <p>Price: {WATER_PRICE_PER_UNIT.toString()} $GROW per 1 Droplet</p>
                <div>
                  <label>Amount: </label>
                  <input
                    type="number" min="1" step="1" value={buyWaterAmount}
                    onChange={(e) => {
                         const val = Number(e.target.value);
                         if (!isNaN(val) && val >= 1) { setBuyWaterAmount(val); }
                         else if (!isNaN(val) && val < 1) { setBuyWaterAmount(1); }
                         else { setBuyWaterAmount(1); }
                     }}
                  />
                </div>
                <p className="buy-water-total"> Total Cost: {(WATER_PRICE_PER_UNIT * buyWaterAmount).toString()} $GROW </p>
                <button className="buy-water-confirm-btn" onClick={() => handleBuy('water', 0, WATER_PRICE_PER_UNIT, buyWaterAmount)} disabled={buyLoading || buyWaterAmount < 1} > {buyLoading ? 'Purchasing...' : 'Buy Now'} </button>
                 <p className="pump-link" style={{marginTop: '1rem'}}>Need $GROW? Buy on <a href="https://pump.fun" target="_blank" rel="noopener noreferrer">pump.fun</a></p>
              </div>
            </div>
        </div> </div>
      )}

      {/* Modal: Inventory */}
      {showInventory && (
          <div className="modal-backdrop">
              <div className="modal-content">
                  <button onClick={() => setShowInventory(false)} className="modal-close-btn">X</button>
                  <h3>INVENTORY</h3>
                  <Inventory
                      inventory={gameState.inventory}
                      updateGameState={updateGameStateAndBalance}
                      isPlantActive={isPlantActive}
                  />
              </div>
          </div>
      )}

      {/* Modal: Panen Sukses */}
      {showHarvest && (
        <div className="modal-backdrop">
          <div className="modal-content harvest-success-content">
            <button onClick={() => setShowHarvest(false)} className="modal-close-btn">X</button>
            <img src={harvestMascot} alt="Harvest Success" />
            <h2>HARVEST SUCCESSFUL!</h2>
            <p>You successfully harvested your {harvestedSeedName} plant!</p>
            <p style={{fontSize: '0.9rem', color: '#555'}}>(Your $GROW reward has been sent to your wallet)</p>
            <button onClick={() => setShowHarvest(false)}> Keep Growing! </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
