// src/api.jsx

import axios from 'axios';

// Buat instance axios
const apiClient = axios.create({
  baseURL: 'http://127.0.0.1:8000/api', // PASTIKAN URL Backend Benar
  headers: {
    'Content-Type': 'application/json',
  },
});

// === INTERCEPTOR PENTING ===
// Ini akan OTOMATIS menambahkan token ke setiap request jika kita sudah login
apiClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('access_token'); // Ambil token dari local storage
    if (token) {
      // Jika token ada, tambahkan ke header Authorization
      config.headers['Authorization'] = 'Bearer ' + token;
      console.log("Token ditambahkan ke header:", config.headers['Authorization']); // Tambahkan log ini
    } else {
      console.log("Tidak ada token di local storage."); // Tambahkan log ini
    }
    return config;
  },
  (error) => {
    // Lakukan sesuatu jika ada error request
    console.error("Error dalam interceptor request:", error);
    return Promise.reject(error);
  }
);
// === AKHIR INTERCEPTOR ===


// (Opsional tapi bagus) Tambahkan interceptor respons untuk menangani token refresh jika 401
apiClient.interceptors.response.use(
  (response) => {
    // Jika request berhasil, langsung kembalikan respons
    return response;
  },
  async (error) => {
    const originalRequest = error.config;

    // Jika error 401 dan BUKAN request refresh token itu sendiri
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true; // Tandai agar tidak loop tak terbatas
      const refreshToken = localStorage.getItem('refresh_token');

      if (refreshToken) {
        console.log("Mencoba refresh token...");
        try {
          // Buat request BARU untuk refresh token (jangan gunakan apiClient agar tidak kena interceptor request)
          const refreshResponse = await axios.post('http://127.0.0.1:8000/api/auth/token/refresh/', {
            refresh: refreshToken,
          });

          const newAccessToken = refreshResponse.data.access;
          localStorage.setItem('access_token', newAccessToken); // Simpan token baru
          console.log("Token berhasil di-refresh.");

          // Update header request asli dengan token baru
          apiClient.defaults.headers.common['Authorization'] = 'Bearer ' + newAccessToken;
          originalRequest.headers['Authorization'] = 'Bearer ' + newAccessToken;

          // Coba lagi request asli
          return apiClient(originalRequest);

        } catch (refreshError) {
          console.error("Gagal refresh token:", refreshError);
          // Gagal refresh, hapus token lama & redirect ke login (atau handle logout)
          localStorage.removeItem('access_token');
          localStorage.removeItem('refresh_token');
          // Mungkin panggil fungsi logout global Anda di sini jika ada
          window.location.reload(); // Cara sederhana untuk memaksa logout
          return Promise.reject(refreshError);
        }
      } else {
         console.log("Tidak ada refresh token, logout.");
         localStorage.removeItem('access_token'); // Pastikan access token juga dihapus
         window.location.reload();
      }
    }
    // Kembalikan error jika bukan 401 atau sudah retry
    return Promise.reject(error);
  }
);


export default apiClient;
