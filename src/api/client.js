import { retryDeadline } from "./retry.js";
import { accessRevision, sessionMarker, browserHeaders, isCurrent, endSession } from "./session.js";
import axios from 'axios';

const apiClient = axios.create({
  withCredentials: true,
  baseURL: import.meta.env?.VITE_API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  if (/^(?:[a-z][a-z0-9+.-]*:|[/\\]{2})/i.test(config.url)) throw new Error("Expected a relative API path");
  config.sessionMarker = sessionMarker();
  config.accessRevision = accessRevision();
  Object.assign(config.headers, browserHeaders());
  return config;
});

// ── Response interceptor — normalize errors, handle expired tokens ───────────
apiClient.interceptors.response.use(
  (response) => {
    if (response.config && "sessionMarker" in response.config && (!isCurrent(response.config.sessionMarker) || response.config.accessRevision !== accessRevision()))
      return Promise.reject(new Error("Session changed"));
    return response;
  },
  (error) => {
    const status = error.response?.status;
    const message = error.response?.data?.error || error.message || 'Something went wrong';

    const marker = error.config?.sessionMarker;
    const path = error.config?.url;
    const credentialFailure = path === "/auth/login" ||
      (path === "/auth/change-password" && message === "Current password is incorrect");
    if (marker && isCurrent(marker) && error.config.accessRevision === accessRevision()) {
      if ((status === 401 && !credentialFailure) ||
          (status === 403 && (["/access/me", "/auth/me"].includes(path) || message === "Browser session changed. Sign in again."))) endSession();
      else if (status === 403) window.dispatchEvent(new Event("refresh-access"));
    }

    return Promise.reject({
      status,
      ...(status === 429 ? { retryAt: retryDeadline(error.response.headers, path) } : {}),
      message,
      ...((error.config?.url?.startsWith('/school/settings') || error.config?.url?.startsWith('/hr/') || error.config?.url?.startsWith('/payroll/') || error.config?.url?.startsWith('/accounting/')) && Array.isArray(error.response?.data?.fields)
        ? { fields: error.response.data.fields } : {}),
      details: error.response?.data?.details || null,
    });
  }
);

export default apiClient;