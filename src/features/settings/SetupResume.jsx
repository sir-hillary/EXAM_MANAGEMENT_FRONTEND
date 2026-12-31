import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../../context/AuthContext";
import { configurationApi } from "../../api/configuration.api";

export default function SetupResume() {
  const { role, user, roles = [role] } = useAuth();
  if (!user?.id || !roles.some((value) => ["admin", "SCHOOL_ADMIN"].includes(value))) return null;
  return <ResumePrompt key={user.id} userId={user.id} role={role} />;
}

function ResumePrompt({ userId, role }) {
  const [hidden, setHidden] = useState(false);
  const { data, isError } = useQuery({
    queryKey: ["school-configuration", userId, role, "onboarding"],
    queryFn: configurationApi.onboarding,
    retry: false,
    refetchOnMount: "always",
  });
  if (hidden || isError || !data?.checks || data.completed || data.school?.status !== "SETUP") return null;
  const checks = data.checks;
  const step =
    !checks.profile || !checks.localization
      ? "profile"
      : !checks.active_year || !checks.active_term
        ? "calendar"
        : !checks.merchant
          ? "payments"
          : "review";
  return (
    <aside className="mx-auto mb-4 flex max-w-7xl flex-wrap items-center justify-between gap-3 rounded-2xl border border-teal-200 bg-teal-50 p-4 text-teal-950">
      <Link className="font-bold underline underline-offset-4" to={"/settings/setup?step=" + step}>
        Continue school setup
      </Link>
      <Link className="text-sm font-semibold" to="/settings/readiness">
        Launch readiness →
      </Link>
      <button className="min-h-11 px-2 text-sm" onClick={() => setHidden(true)}>
        Dismiss
      </button>
    </aside>
  );
}
