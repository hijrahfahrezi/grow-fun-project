// src/api.js

import axios from 'axios';

// Buat instance axios
const apiClient = axios.create({
  // Pastikan URL ini benar sesuai tempat backend Anda berjalan
  baseURL: 'http://127.0.0.1:8000/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

// === INTERCEPTOR REQUEST: Menambahkan Token Otomatis ===
apiClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('access_token'); // Ambil token dari local storage
    if (token) {
      // Jika token ada, tambahkan ke header Authorization
      config.headers['Authorization'] = 'Bearer ' + token;
      // console.log("Token ditambahkan ke header:", config.headers['Authorization']); // Hapus/komentari log ini jika sudah tidak perlu
    } else {
      // console.log("Tidak ada token di local storage."); // Hapus/komentari log ini jika sudah tidak perlu
    }
    return config; // Kembalikan config yang sudah dimodifikasi (atau asli)
  },
  (error) => {
    // Lakukan sesuatu jika ada error saat menyiapkan request
    console.error("Error dalam interceptor request:", error);
    return Promise.reject(error); // Lanjutkan error ke pemanggil
  }
);

// === INTERCEPTOR RESPONSE: Menangani Token Refresh Otomatis ===
apiClient.interceptors.response.use(
  (response) => {
    // Jika request berhasil (status 2xx), langsung kembalikan respons
    return response;
  },
  async (error) => {
    const originalRequest = error.config;

    // Cek jika error adalah 401 (Unauthorized) dan BUKAN request refresh token itu sendiri
    // `originalRequest._retry` mencegah loop refresh tak terbatas
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true; // Tandai bahwa kita sudah mencoba refresh
      const refreshToken = localStorage.getItem('refresh_token');

      if (refreshToken) {
        console.log("Token akses expired. Mencoba refresh token...");
        try {
          // Buat request BARU untuk refresh token
          // PENTING: Gunakan axios langsung, BUKAN apiClient, agar tidak kena interceptor request lagi
          const refreshResponse = await axios.post('http://127.0.0.1:8000/api/auth/token/refresh/', {
            refresh: refreshToken,
          });

          const newAccessToken = refreshResponse.data.access;
          localStorage.setItem('access_token', newAccessToken); // Simpan token baru
          console.log("Token berhasil di-refresh.");

          // Update header default apiClient DAN header request asli dengan token baru
          apiClient.defaults.headers.common['Authorization'] = 'Bearer ' + newAccessToken;
          originalRequest.headers['Authorization'] = 'Bearer ' + newAccessToken;

          // Coba lagi request asli yang gagal tadi dengan token baru
          return apiClient(originalRequest);

        } catch (refreshError) {
          console.error("Gagal refresh token:", refreshError);
          // Gagal refresh, kemungkinan refresh token juga expired atau tidak valid
          // Hapus token lama & paksa logout (misal dengan reload halaman)
          localStorage.removeItem('access_token');
          localStorage.removeItem('refresh_token');
          // Anda bisa menambahkan logika redirect ke halaman login di sini
          window.location.reload(); // Cara sederhana memaksa state reset
          return Promise.reject(refreshError);
        }
      } else {
         // Tidak ada refresh token, langsung logout
         console.log("Tidak ada refresh token, logout.");
         localStorage.removeItem('access_token'); // Pastikan access token juga dihapus
         window.location.reload(); // Reload untuk reset state
      }
    }
    // Kembalikan error jika bukan 401 atau sudah pernah retry refresh
    return Promise.reject(error);
  }
);


export default apiClient; // Ekspor instance apiClient agar bisa diimpor di komponen lain
