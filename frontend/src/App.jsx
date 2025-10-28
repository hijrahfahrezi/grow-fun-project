// src/App.jsx - HARGA BIBIT BARU

import React, { useState, useEffect, useCallback } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui';
import { PublicKey, Transaction } from '@solana/web3.js';
import { getOrCreateAssociatedTokenAccount, createTransferInstruction, getAssociatedTokenAddress } from '@solana/spl-token'; // Tambah getAssociatedTokenAddress
import apiClient from './api';
import bs58 from 'bs58';
import './App.css'; // Memuat CSS

// Import komponen game
import GameDashboard from './components/GameDashboard.jsx';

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

// Harga Air (tetap 5000)
const WATER_PRICE_PER_UNIT = 5000;
const WATER_BUY_AMOUNT = 1; // Backend mengharapkan quantity per unit
const WATER_COST = WATER_PRICE_PER_UNIT; // Harga per 1 unit = 5000

// --- HARGA BIBIT BARU (0 DESIMAL) ---
const SEED_PRICES = {
  1: { name: 'Normal', price: 50000,  itemId: 1, img: plantImg1, desc: "Hasil panen standar." },
  2: { name: 'Rare',   price: 100000, itemId: 2, img: plantImg2, desc: "Hasil panen lebih tinggi." },
  3: { name: 'Epic',   price: 200000, itemId: 3, img: plantImg3, desc: "Hasil panen tertinggi." },
};
// --- AKHIR PERUBAHAN ---

const LOGIN_MESSAGE = "Sign this message to log in to grow.fun.";

function App() {
  const { connected, publicKey, signMessage, sendTransaction } = useWallet();
  const { connection } = useConnection();

  // State aplikasi
  const [gameState, setGameState] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loginError, setLoginError] = useState(null);
  const [buyLoading, setBuyLoading] = useState(false);
  const [buyError, setBuyError] = useState(null);

  // State Modal
  const [showShop, setShowShop] = useState(false);
  const [showWater, setShowWater] = useState(false);
  const [showHarvest, setShowHarvest] = useState(false);
  const [harvestedSeedName, setHarvestedSeedName] = useState("");

  // State Modal Beli Air
  const [buyWaterAmount, setBuyWaterAmount] = useState(1);


  // === FUNGSI INTI ===
  const fetchGameState = useCallback(async () => {
    if (!gameState) setLoading(true); setLoginError(null);
    try { const response = await apiClient.get('/game/state/'); setGameState(response.data); }
    catch (err) { console.error("Gagal fetch game state:", err); handleLogout(); }
    finally { if (!gameState) setLoading(false); }
  }, [gameState]);

  useEffect(() => {
    const token = localStorage.getItem('access_token');
    if (token && !gameState && connected) { fetchGameState(); }
    if (!token && gameState) { setGameState(null); }
  }, [fetchGameState, connected]);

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
    } catch (err) {
      console.error("Login Gagal:", err);
      const errMsg = err.response?.data?.error || "Login gagal. Pastikan Anda sign message yang benar.";
      setLoginError(errMsg);
    } finally { setLoading(false); }
  };

  const handleLogout = () => {
    localStorage.removeItem('access_token'); localStorage.removeItem('refresh_token');
    setGameState(null); setLoginError(null); setBuyError(null);
  };

  // === FUNGSI PEMBELIAN (DENGAN PENGECEKAN SALDO) ===
  const handleBuy = async (itemType, itemId, amountInTokensPerUnit, quantity) => {
    if (!publicKey || !connection) { setBuyError('Wallet atau koneksi tidak siap.'); return; }
    if (!GROW_TOKEN_MINT_ADDRESS || !DEV_WALLET_ADDRESS) { setBuyError("Konfigurasi ENV (VITE_...) belum di-set di file .env"); return; }
    if (quantity < 1) { setBuyError("Jumlah pembelian tidak valid."); return; }

    setBuyLoading(true);
    setBuyError(null);

    try {
      const growMint = new PublicKey(GROW_TOKEN_MINT_ADDRESS);
      const devWallet = new PublicKey(DEV_WALLET_ADDRESS);

      // Hitung total biaya (angka biasa)
      const totalCostInTokens = amountInTokensPerUnit * quantity;
      const amountInSmallestUnit = totalCostInTokens; // Jumlahnya sama karena 0 desimal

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

      // Gunakan BigInt() saat membuat instruksi transfer
      const transferInstruction = createTransferInstruction(fromAta.address, toAta.address, publicKey, BigInt(amountInSmallestUnit));
      const transaction = new Transaction().add(transferInstruction);
      transaction.feePayer = publicKey; transaction.recentBlockhash = (await connection.getLatestBlockhash()).blockhash;
      const signature = await sendTransaction(transaction, connection);
      await connection.confirmTransaction(signature, 'confirmed');

      const response = await apiClient.post('/shop/verify-purchase/', { transaction_signature: signature, item_type: itemType, item_id: itemId, quantity: quantity });
      updateGameState(response.data);
      if (itemType === 'water') setShowWater(false); else setShowShop(false);

    } catch (err) {
      console.error('Pembelian Gagal:', err);
      let errMsg = err.message || 'Pembelian gagal.';
      if (err.response?.data?.error) {
         if (err.response.data.error.includes("not confirmed or found")) { errMsg = "Verifikasi transaksi gagal. Coba lagi beberapa saat."; }
         else { errMsg = `Error: ${err.response.data.error}`; }
      } else if (err.name === 'WalletSendTransactionError' || err.name === 'WalletSignTransactionError') { errMsg = 'Transaksi dibatalkan atau gagal dikirim.'; }
      setBuyError(errMsg);
    } finally { setBuyLoading(false); }
  };

  // Helper untuk update state
  const updateGameState = (newGameState) => { setGameState(newGameState); };

  // Helper untuk modal panen sukses
  const showHarvestSuccess = (seedName) => { setHarvestedSeedName(seedName); setShowHarvest(true); };


  // === RENDER TAMPILAN ===
  if (loading && !gameState && connected) {
     return ( <div className="App"><main className="App-main"><div className="login-box" style={{ textAlign: 'center' }}>Loading Game Data...</div></main></div> )
  }

  return (
    <div className="App">
      {/* --- HEADER --- */}
      <header className="header">
        <div className="header-logo"> <img src={logo} alt="Grow Logo" /> <span>GROW</span> </div>
        {gameState && ( <div className="header-stats"> <span>💧 Tetesan Air: {gameState.profile.water_balance}</span> </div> )}
        <div className="wallet-container"> <WalletMultiButton /> {gameState && ( <button onClick={handleLogout} className="logout-button"> Logout </button> )} </div>
      </header>

      {/* --- KONTEN UTAMA --- */}
      <main className="App-main">
        {/* Tampilan BELUM LOGIN */}
        {!gameState && connected && (
          <div className="login-box">
            <img src={logo} alt="Grow Logo" className="login-logo" />
            <h2 className="login-title">Selamat Datang</h2>
            <p className="login-subtitle">Tanam, siram, dan panen token $GROW Anda!</p>
            <button onClick={handleLogin} disabled={loading} className="login-button-main"> {loading ? 'Logging in...' : 'Login ke Game'} </button>
            {loginError && <p className="login-error">{loginError}</p>}
          </div>
        )}
        {!connected && (
             <div className="login-box">
                <img src={logo} alt="Grow Logo" className="login-logo" />
                <h2 className="login-title">Selamat Datang</h2>
                <p className="login-subtitle">Hubungkan wallet Solana Anda untuk memulai.</p>
             </div>
         )}

        {/* Tampilan SUDAH LOGIN */}
        {gameState && (
          <div className="game-ui-container">
            <div className="main-actions">
              <button onClick={() => { console.log("Tombol Toko diklik"); setShowShop(true); setBuyError(null);}} className="main-action-btn"> 🏪 Toko Tanaman </button>
              <button onClick={() => { console.log("Tombol Air diklik"); setShowWater(true); setBuyError(null);}} className="main-action-btn"> 💧 Dapatkan Air </button>
            </div>
            <GameDashboard gameState={gameState} updateGameState={updateGameState} showHarvestSuccess={showHarvestSuccess}/>
          </div>
        )}
      </main>

      {/* --- MODAL (POP-UP) --- */}
      {/* Modal: Toko Tanaman */}
      {showShop && (
        <div className="modal-backdrop"> <div className="modal-content">
            <button onClick={() => setShowShop(false)} className="modal-close-btn">X</button>
            <h3>🏪 Toko Tanaman</h3>
            {buyError && <p className="error-message">{buyError}</p>}
            <div className="shop-grid">
              {Object.values(SEED_PRICES).map(seed => (
                <div key={seed.itemId} className="shop-card">
                  <img src={seed.img} alt={seed.name} />
                  <h4>Bibit {seed.name}</h4>
                  {/* Harga baru akan tampil di sini */}
                  <p>Harga: {seed.price.toString()} $GROW</p>
                  <p>{seed.desc}</p>
                  {/* Pemanggilan handleBuy sudah benar */}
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
            <h3>💧 Beli Tetesan Air</h3>
            {buyError && <p className="error-message">{buyError}</p>}
            <div id="tab-beli-content" className="tab-content">
              <div className="buy-water-content">
                {/* Harga per 1 unit */}
                <p>Harga: {WATER_PRICE_PER_UNIT.toString()} $GROW per 1 Tetesan Air</p>
                <div>
                  <label>Jumlah Beli: </label>
                  <input
                    type="number" min="1" step="1" value={buyWaterAmount} // Step jadi 1
                    onChange={(e) => {
                         const val = Number(e.target.value);
                         if (!isNaN(val) && val >= 1) { setBuyWaterAmount(val); }
                         else if (!isNaN(val) && val < 1) { setBuyWaterAmount(1); } // Minimum 1
                         else { setBuyWaterAmount(1); } // Default 1
                     }}
                  />
                </div>
                <p className="buy-water-total">
                  {/* Hitung total biasa */}
                  Total Biaya: {(WATER_PRICE_PER_UNIT * buyWaterAmount).toString()} $GROW
                </p>
                {/* Kirim harga per unit (angka biasa) */}
                <button className="buy-water-confirm-btn" onClick={() => handleBuy('water', 0, WATER_PRICE_PER_UNIT, buyWaterAmount)} disabled={buyLoading || buyWaterAmount < 1} > {buyLoading ? 'Membeli...' : 'Beli Sekarang'} </button>
                 <p className="pump-link" style={{marginTop: '1rem'}}>Butuh $GROW? Beli di <a href="https://pump.fun" target="_blank" rel="noopener noreferrer">pump.fun</a></p>
              </div>
            </div>
        </div> </div>
      )}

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
