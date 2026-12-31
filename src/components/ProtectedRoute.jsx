import { useEffect } from "react";
import { temporary, waitLabel } from "../api/retry";
import { useCountdown } from "../hooks/useCountdown";
import { Navigate, useLocation, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import FullPageSpinner from "./ui/FullPageSpinner";

import { hasDuty } from "../features/settings/accessRules";

const ProtectedRoute = ({ allowedRoles, permission }) => {
  const { isAuthenticated, isLoading, role, roles, access, accessQuery, accessKey, logout, restoreError } = useAuth();
  const location = useLocation();

  if (isLoading) return <FullPageSpinner />;

  if (restoreError || accessQuery?.isError) {
    return <AccessRecovery error={restoreError || accessQuery.error} restoring={!!restoreError}
      checking={accessQuery?.isFetching} refetch={accessQuery?.refetch} logout={logout} />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  const assignedRoles = Array.isArray(roles) ? roles : [role];

  if (allowedRoles && !allowedRoles.some((allowedRole) => assignedRoles.includes(allowedRole))) {
    if (permission && accessQuery?.isPending) return <FullPageSpinner />;
    if (permission && hasDuty(access, permission)) return <Outlet key={accessKey} />;
    return <Navigate to="/unauthorized" replace />;
  }

  return <Outlet key={accessKey} />;
};

export default ProtectedRoute;

function AccessRecovery({ error, restoring, checking, refetch, logout }) {
  const wait = useCountdown(error?.retryAt);
  const limited = error?.status === 429;
  const retry = () => {
    if (restoring) window.dispatchEvent(new Event("retry-session"));
    else refetch({ cancelRefetch: false });
  };

  useEffect(() => {
    if (checking || !temporary(error)) return;
    const remaining = () => Math.max(0, (error.retryAt ?? 0) - Date.now());
    let timer;
    const resume = () => {
      clearTimeout(timer);
      // A timer can fire just before the wall-clock deadline. Keep one
      // pending check, including when connectivity returns during cooldown.
      const delay = remaining();
      if (delay > 0) {
        timer = setTimeout(resume, delay);
        return;
      }
      if (!navigator.onLine) return;
      if (restoring) window.dispatchEvent(new Event("retry-session"));
      else refetch({ cancelRefetch: false });
    };
    timer = setTimeout(resume, error.retryAt == null ? 15000 : remaining());
    window.addEventListener("online", resume);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("online", resume);
    };
  }, [checking, error, restoring, refetch]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-4 px-6">
      <h1 className="text-xl font-semibold">{limited ? "Access check paused" : "Unable to verify your access"}</h1>
      <p role="alert">{limited ? "The school server is busy. We’ll check your access again automatically."
        : "Check your connection and try again to reopen your workspace."}</p>
      <button className="btn-primary min-h-12" disabled={checking || wait > 0} onClick={retry}>
        {checking ? "Checking access…" : wait ? "Retrying in " + waitLabel(wait) : "Try again"}
      </button>
      <button className="btn-secondary min-h-12" onClick={() => logout()}>Sign out</button>
    </main>
  );
}
