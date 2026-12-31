import SchoolConfiguration from "./SchoolConfiguration";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpRight,
  CalendarDays,
  BookOpen,
  Wallet,
  UsersRound,
  GraduationCap,
  ShieldCheck,
} from "lucide-react";
import { academicApi } from "../../api/academic.api";
import { useSchoolName } from "../../schoolConfig";

const destinations = [
  [ShieldCheck, "Launch readiness", "Check academic setup, admissions and fee coverage", "/settings/readiness"],
  [
    CalendarDays,
    "Academic calendar",
    "Academic years, terms, divisions and class capacity",
    "/academic-admin",
  ],
  [
    GraduationCap,
    "Subjects and assignments",
    "Choose subject offerings for each class and year",
    "/teaching/offerings",
  ],
  [Wallet, "Fee plans", "Configure charges by grade, residence and term", "/settings/fee-plans"],
  [BookOpen, "Exam clearance", "Manage an examination to select its fee policy", "/examinations"],
  [UsersRound, "User management", "Account links, family access and teacher invitations", "/users"],
  [ShieldCheck, "Account security", "Your password and display preferences", "/account"],
];

export default function SchoolSettings() {
  const schoolName = useSchoolName();
  const years = useQuery({
    queryKey: ["academic", "settings", "years"],
    queryFn: () => academicApi.years({ status: "ACTIVE", page: 1, limit: 100 }),
  });
  return (
    <div className="settings-home space-y-5">
      <header className="settings-banner">
        <p>{schoolName}</p>
        <h1>School settings</h1>
        <div className="mt-3 text-sm">
          {years.isLoading ? (
            "Loading academic year…"
          ) : years.isError ? (
            <button className="underline" onClick={() => years.refetch()}>
              Retry academic year lookup
            </button>
          ) : years.data.data.length ? (
            years.data.data.map((y) => (
              <div key={y.id}>
                Active year · {y.name} · {y.starts_on} – {y.ends_on}
              </div>
            ))
          ) : (
            "No active academic year"
          )}
        </div>
      </header>
      <Link className="settings-box flex items-center justify-between gap-3 hover:border-teal-600" to="/settings/setup">
        <span><strong>Guided school setup</strong><br />Review your profile, calendar and payments</span><ArrowUpRight aria-hidden="true" />
      </Link>
      <SchoolConfiguration />
      <h2 className="font-semibold">Related tools</h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {destinations.map(([Icon, title, hint, to]) => (
          <Link className="settings-box group hover:border-teal-600" key={to} to={to}>
            <div className="flex justify-between items-center text-teal-700">
              <Icon size={23} />
              <ArrowUpRight size={18} />
            </div>
            <h2 className="mt-4">{title}</h2>
            <p className="text-slate-600">{hint}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
