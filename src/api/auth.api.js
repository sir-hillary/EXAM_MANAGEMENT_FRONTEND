import apiClient from './client';

export const authApi = {
  login:            (credentials) =>
    apiClient.post('/auth/login', credentials).then(r => r.data),

  getMe:            () =>
    apiClient.get('/auth/me', { timeout: 12000 }).then(r => r.data),

  logout: () => apiClient.post("/auth/logout", {}, { timeout: 8000 }),
  logoutAll: () => apiClient.post("/auth/logout-all", {}).then(r => r.data),
  forceLogout: (id, reason) =>
    apiClient.post("/auth/accounts/" + encodeURIComponent(id) + "/force-logout", { reason }).then(r => r.data),

  changePassword:   (payload) =>
    apiClient.post('/auth/change-password', payload).then(r => r.data),
};