import { invalidateAccess, sessionKey, bindSession, endSession, isCurrent } from "../api/session";
/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, useEffect, useMemo } from 'react';
import { authApi } from '../api';
import { accessApi } from "../api/access.api";
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { accessSignature, liveIdentity } from "./liveAccess";
import { brandingKey } from "../schoolConfig";

function discardProtectedData(client) {
  invalidateAccess();
  client.removeQueries({
    predicate: ({ queryKey }) => queryKey[0] !== "my-access" && queryKey[0] !== brandingKey[0],
  });
  client.getMutationCache().clear();
}

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [account, setAccount] = useState(null);
  const [restoreError, setRestoreError] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const queryClient = useQueryClient();

  useEffect(() => {
    let generation = 0;
    const clear = () => {
      generation++;
      setRestoreError(null);
      queryClient.clear();
      setAccount(null);
      setIsLoading(false);
    };
    const restore = async () => {
      clear();
      const id = generation;
      const marker = localStorage.getItem(sessionKey);
      localStorage.removeItem("token");
      bindSession(marker);
      localStorage.removeItem("user");
      if (!marker) return;
      setIsLoading(true);
      try {
        const res = await authApi.getMe();
        if (generation === id && isCurrent(marker)) {
          if (!res.csrf_token) return endSession();
          bindSession(marker, res.csrf_token);
          setAccount(res.data);
        }
      } catch (error) {
        if (generation !== id || !isCurrent(marker)) return;
        if ([401,403,404].includes(error.status)) endSession();
        else setRestoreError(error);
      } finally {
        if (generation === id) setIsLoading(false);
      }
    };
    const sync = event => {
      if (event.key === null || event.key === sessionKey) restore();
    };
    const refresh = () => queryClient.invalidateQueries({
      queryKey: ["my-access"],
      predicate: query => !query.state.error,
    });
    window.addEventListener("retry-session", restore);
    window.addEventListener("storage", sync);
    window.addEventListener("session-ended", clear);
    window.addEventListener("refresh-access", refresh);
    restore();
    return () => {
      generation++;
      window.removeEventListener("retry-session", restore);
      window.removeEventListener("storage", sync);
      window.removeEventListener("session-ended", clear);
      window.removeEventListener("refresh-access", refresh);
    };
  }, [queryClient]);

  const login = async (email, password) => {
    const res = await authApi.login({ email, password });
    setRestoreError(null);
    queryClient.clear();
    if (!res.csrf_token) throw new Error("Secure browser session unavailable.");
    const marker = crypto.randomUUID();
    localStorage.setItem(sessionKey, marker);
    bindSession(marker, res.csrf_token);
    setAccount(res.data);
    return res.data;
  };

  const logout = async (alreadyRevoked = false) => {
    const marker = localStorage.getItem(sessionKey);
    if (!isCurrent(marker)) return;
    try {
      if (!alreadyRevoked) await authApi.logout();
    } catch (error) {
      if (error.status !== 401 && isCurrent(marker)) {
        window.alert("Could not confirm server sign-out. Clear this site's cookies before sharing this device.");
      }
    } finally {
      if (isCurrent(marker)) endSession();
    }
  };

  const accessQuery = useQuery({
    queryKey: ["my-access", account?.id],
    queryFn: async ({ signal, queryKey }) => {
      const marker = localStorage.getItem(sessionKey);
      try {
        const next = await accessApi.me(signal);
        if (signal.aborted || !isCurrent(marker)) throw new Error("Session changed");
        if (!liveIdentity(account, next)) {
          endSession();
          throw new Error("Account permissions changed. Sign in again.");
        }
        const previous = queryClient.getQueryData(queryKey);
        if (previous && accessSignature(previous) !== accessSignature(next)) {
          discardProtectedData(queryClient);
        }
        return next;
      } catch (error) {
        if (!signal.aborted && isCurrent(marker)) discardProtectedData(queryClient);
        throw error;
      }
    },
    enabled: !!account?.id,
    retry: false,
    gcTime: 0,
    staleTime: 0,
    networkMode: "always",
    refetchOnWindowFocus: query => !query.state.error,
    refetchOnReconnect: false,
    refetchInterval: query => query.state.error ? false : 30000,
  });
  const access = accessQuery.isSuccess && accessQuery.data?.account_id === account?.id ? accessQuery.data : null;
  const user = useMemo(() => liveIdentity(account, access), [account, access]);
  const value = {
    access,
    accessKey: access ? accessSignature(access) : null,
    accessQuery,
    restoreError,
    user,
    isAuthenticated: !!user,
    isLoading: isLoading || (!!account && accessQuery.isPending),
    role: user?.role ?? null,
    roles: Array.isArray(user?.roles) ? user.roles : user?.role ? [user.role] : [],
    login,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};