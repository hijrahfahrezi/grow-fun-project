// src/App.jsx - FINAL LAYOUT + SINGLE PLANT + INVENTORY MODAL + SALDO GROW

import React, { useState, useEffect, useCallback } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui';
import { PublicKey, Transaction } from '@solana/web3.js';
import { getOrCreateAssociatedTokenAccount, createTransferInstruction, getAssociatedTokenAddress } from '@solana/spl-token';
import apiClient from './api';
import bs58 from 'bs58';
import './App.css'; // Memuat CSS

// Import komponen game
// import GameDashboard from './components/GameDashboard.jsx'; // Tidak dipakai lagi
import PlantBed from './components/PlantBed.jsx'; // Tampilkan PlantBed langsung
import Inventory from './components/Inventory.jsx'; // Akan dimasukkan ke modal

// Import aset gambar
import logo from './assets/logo.png';
import plantImg1 from './assets/plant_level_1.png';
import plantImg2 from './assets/plant_level_2.png';
import plantImg3 from './assets/plant_level_3.png';
import harvestMascot from './assets/maskot_panen.png';

// Baca ENV Vars
const GROW_TOKEN_MINT_ADDRESS = import.meta.env.VITE_GROW_TOKEN_MINT_ADDRESS;
const DEV_WALLET_ADDRESS = import.meta.env.VITE_DEV_WALLET_ADDRESS;
const DECIMALS = 0; // 0 Desimal

// Harga Air
const WATER_PRICE_PER_UNIT = 5000;

// Harga Bibit
const SEED_PRICES = {
  1: { name: 'Normal', price: 50000,  itemId: 1, img: plantImg1, desc: "Hasil panen standar." },
  2: { name: 'Rare',   price: 100000, itemId: 2, img: plantImg2, desc: "Hasil panen lebih tinggi." },
  3: { name: 'Epic',   price: 200000, itemId: 3, img: plantImg3, desc: "Hasil panen tertinggi." },
};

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

  // --- STATE BARU: Saldo GROW ---
  const [growBalance, setGrowBalance] = useState(0);
  // -----------------------------

  // State Modal
  const [showShop, setShowShop] = useState(false);
  const [showWater, setShowWater] = useState(false);
  const [showHarvest, setShowHarvest] = useState(false);
  const [harvestedSeedName, setHarvestedSeedName] = useState("");
  const [buyWaterAmount, setBuyWaterAmount] = useState(1);
  // --- STATE BARU: Modal Inventory ---
  const [showInventory, setShowInventory] = useState(false);
  // ------------------------------------

  // Hapus state activeGameView
  // const [activeGameView, setActiveGameView] = useState('plants');

  // === FUNGSI BARU: Fetch Saldo GROW ===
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
  }, [connected, publicKey, connection]); // Dependensi

  // === FUNGSI INTI (Fetch State) ===
  const fetchGameState = useCallback(async () => {
    if (!gameState) setLoading(true); setLoginError(null);
    try {
      const response = await apiClient.get('/game/state/');
      setGameState(response.data);
      fetchGrowBalance(); // Panggil fetchGrowBalance SETELAH game state di-load
    }
    catch (err) { console.error("Gagal fetch game state:", err); handleLogout(); }
    finally { if (!gameState) setLoading(false); }
  }, [gameState, fetchGrowBalance]); // Tambahkan fetchGrowBalance

  useEffect(() => {
    const token = localStorage.getItem('access_token');
    if (token && !gameState && connected) {
      fetchGameState(); // Ini akan otomatis memanggil fetchGrowBalance
    }
    if (!token && gameState) { setGameState(null); }
  }, [fetchGameState, connected]);

  // === FUNGSI LOGIN ===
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
      fetchGrowBalance(); // Panggil fetchGrowBalance SETELAH login sukses
    } catch (err) {
      console.error("Login Gagal:", err);
      const errMsg = err.response?.data?.error || "Login gagal. Pastikan Anda sign message yang benar.";
      setLoginError(errMsg);
    } finally { setLoading(false); }
  };

  // === FUNGSI LOGOUT ===
  const handleLogout = () => {
    localStorage.removeItem('access_token'); localStorage.removeItem('refresh_token');
    setGameState(null); setLoginError(null); setBuyError(null);
    setGrowBalance(0); // Reset saldo GROW saat logout
  };

  // Helper update state (diperbarui untuk refresh saldo)
  const updateGameStateAndBalance = useCallback((newGameState) => {
      setGameState(newGameState);
      // Beri jeda sedikit agar blockchain (panen) atau DB (beli) sempat update
      // sebelum kita mengecek saldo baru.
      setTimeout(() => {
          fetchGrowBalance();
      }, 2000); // Jeda 2 detik
  }, [fetchGrowBalance]); // Dependensi

  // === FUNGSI PEMBELIAN (Panggil updateGameStateAndBalance) ===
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
      
      // Gunakan fungsi update yang baru
      updateGameStateAndBalance(response.data);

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


  // Helper modal panen
  const showHarvestSuccess = (seedName) => {
    setHarvestedSeedName(seedName);
    setShowHarvest(true);
    // Refresh saldo GROW setelah panen
    setTimeout(() => fetchGrowBalance(), 2000); // Jeda 2 detik
  };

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
  }, [connected, connecting, wallet, select, handleLogin]); // Dependensi useCallback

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
             <p className="landing-subtitle"> $Grow isn't just a memecoin, it's a living ecosystem where <br/> your plants grow and your bags do too. 💧 </p>
             <div className="landing-buttons"> <button onClick={handleGrowBagClick} disabled={isButtonDisabled} className="grow-bag-btn"> {buttonText} </button> D</div>
             {loginError && <p className="error-message landing-error">{loginError}</p>}
         </div>
      </div>
    );
  }

  // Tampilan Game UI (Sudah Login)
  return (
    <div className="App game-ui">
      {/* Header Game */}
      <header className="game-header">
        <div className="game-header-logo"> <img src={logo} alt="Grow Logo" /> <span>GROW.FUN</span> </div>
        <div className="game-header-stats">
            <span>
                <img src={logo} alt="$GROW" className="header-token-icon" /> 
                $GROW: {growBalance.toLocaleString()}
            </span>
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
              {/* Tombol Inventory Buka Modal */}
              <button className={`store-button ${showInventory ? 'active' : ''}`} onClick={() => setShowInventory(true)}> INVENTORY </button>
              {/* Tombol My Garden dihapus */}
          </aside>
          <section className="main-game-area">
              {/* Tampilkan PlantBed Langsung */}
              <PlantBed
                  plants={gameState.plants} // Kirim data tanaman
                  updateGameState={updateGameStateAndBalance} // Kirim fungsi update baru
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
              {Object.values(SEED_PRICES).map(seed => (
                <div key={seed.itemId} className="shop-card">
                  <img src={seed.img} alt={seed.name} />
                  <h4>Bibit {seed.name}</h4>
                  <p>Harga: {seed.price.toString()} $GROW</p>
                  <p>{seed.desc}</p>
                  <button className="shop-buy-btn" onClick={() => handleBuy('seed', seed.itemId, seed.price, 1)} disabled={buyLoading}> {buyLoading ? '...' : 'Beli 1 Bibit'} </button>
                </div>
              ))}
            </div>
             <p className="pump-link" style={{marginTop: '1.5rem'}}>Butuh $GROW? Beli di <a href="https://pump.fun" target="_blank" rel="noopener noreferrer">pump.fun</a></p>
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
                <p>Harga: {WATER_PRICE_PER_UNIT.toString()} $GROW per 1 Tetesan Air</p>
                <div>
                  <label>Jumlah Beli: </label>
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
                <p className="buy-water-total"> Total Biaya: {(WATER_PRICE_PER_UNIT * buyWaterAmount).toString()} $GROW </p>
                <button className="buy-water-confirm-btn" onClick={() => handleBuy('water', 0, WATER_PRICE_PER_UNIT, buyWaterAmount)} disabled={buyLoading || buyWaterAmount < 1} > {buyLoading ? 'Membeli...' : 'Beli Sekarang'} </button>
                 <p className="pump-link" style={{marginTop: '1rem'}}>Butuh $GROW? Beli di <a href="https://pump.fun" target="_blank" rel="noopener noreferrer">pump.fun</a></p>
              </div>
            </div>
        </div> </div>
      )}

      {/* --- MODAL BARU: Inventory --- */}
      {showInventory && (
          <div className="modal-backdrop">
              <div className="modal-content">
                  <button onClick={() => setShowInventory(false)} className="modal-close-btn">X</button>
                  <h3>INVENTORY</h3>
                  {/* Masukkan komponen Inventory di sini */}
                  <Inventory
                      inventory={gameState.inventory}
                      updateGameState={updateGameStateAndBalance} // Kirim fungsi update baru
                      isPlantActive={isPlantActive} // Kirim status tanaman
                  />
              </div>
          </div>
      )}
      {/* ----------------------------- */}


      {/* Modal: Panen Sukses */}
      {showHarvest && (
        <div className="modal-backdrop">
          <div className="modal-content harvest-success-content">
            <button onClick={() => setShowHarvest(false)} className="modal-close-btn">X</button>
            <img src={harvestMascot} alt="Panen Sukses" />
            <h2>PANEN BERHASIL!</h2>
            <p>Anda berhasil memanen bibit **{harvestedSeedName}**!</p>
            <p style={{fontSize: '0.9rem', color: '#555'}}>(Reward $GROW sudah masuk ke wallet Anda)</p>
            <button onClick={() => setShowHarvest(false)}> Lanjutkan Menanam! </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
