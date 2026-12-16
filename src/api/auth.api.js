import apiClient from './client';

export const authApi = {
  login:            (credentials) =>
    apiClient.post('/auth/login', credentials).then(r => r.data),

  getMe:            () =>
    apiClient.get('/auth/me').then(r => r.data),

  changePassword:   (payload) =>
    apiClient.post('/auth/change-password', payload).then(r => r.data),
};