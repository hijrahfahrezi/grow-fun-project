// frontend/vite.config.js

import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { nodePolyfills } from 'vite-plugin-node-polyfills'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    nodePolyfills({
      // Ini akan menyediakan 'Buffer' dan 'global'
      // yang dibutuhkan oleh library Solana
      globals: {
        Buffer: true, 
        global: true,
        process: true,
      },
    })
  ],
})
