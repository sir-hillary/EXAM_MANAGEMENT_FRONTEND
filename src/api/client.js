import axios from 'axios';

const apiClient = axios.create({
  baseURL: import.meta.env?.VITE_API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// ── Request interceptor — attach the JWT to every outgoing request ───────────
apiClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// ── Response interceptor — normalize errors, handle expired tokens ───────────
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const message = error.response?.data?.error || error.message || 'Something went wrong';

    // Login and password-change failures do not imply an expired session.
    const credentialFailure = ['/auth/login', '/auth/change-password'].includes(error.config?.url);
    if (status === 401 && !credentialFailure) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }

    return Promise.reject({
      status,
      message,
      details: error.response?.data?.details || null,
    });
  }
);

export default apiClient;