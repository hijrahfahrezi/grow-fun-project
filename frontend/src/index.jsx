// src/index.jsx

// --- TAMBAHAN POLYFILL JIKA BELUM ADA ---
// import { Buffer } from 'buffer';
// window.Buffer = Buffer;
// Jika Anda menggunakan vite.config.js dengan vite-plugin-node-polyfills,
// baris di atas TIDAK diperlukan. Pastikan vite.config.js Anda sudah benar.
// ------------------------------------

import React, { useMemo } from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
// Ganti './App.css' menjadi './index.css' jika Anda punya file CSS global terpisah
// Jika tidak, biarkan './App.css' untuk memuat style utama
import './App.css';

// Import yang diperlukan untuk Wallet Adapter
import { ConnectionProvider, WalletProvider } from '@solana/wallet-adapter-react';
import { WalletAdapterNetwork } from '@solana/wallet-adapter-base';
import { PhantomWalletAdapter, SolflareWalletAdapter } from '@solana/wallet-adapter-wallets';
import { WalletModalProvider } from '@solana/wallet-adapter-react-ui';
import { clusterApiUrl } from '@solana/web3.js';

// Import CSS untuk tombol wallet
import '@solana/wallet-adapter-react-ui/styles.css';

// Komponen wrapper (Tidak Berubah)
const AppWithWallet = () => {
  const network = WalletAdapterNetwork.Devnet;
  const endpoint = useMemo(() => clusterApiUrl(network), [network]);

  const wallets = useMemo(
    () => [
      new PhantomWalletAdapter(),
      new SolflareWalletAdapter(),
    ],
    []
  );

  return (
    <ConnectionProvider endpoint={endpoint}>
      <WalletProvider wallets={wallets} autoConnect>
        <WalletModalProvider>
          <App />
        </WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
};

// Render cara Vite (Tidak Berubah)
ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AppWithWallet />
  </React.StrictMode>
);
