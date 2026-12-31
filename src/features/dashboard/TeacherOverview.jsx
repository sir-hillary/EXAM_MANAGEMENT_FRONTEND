import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  UsersRound, CalendarClock, CalendarCheck, ClipboardCheck, ClipboardList, Megaphone,
} from "lucide-react";
import { assessmentsApi } from "../../api/assessments.api.js";
import RegisterActivity from "./RegisterActivity";
import PageHeader from "../../components/ui/PageHeader";

const shortcuts = [
  { to: "/students", label: "My students", description: "View your class lists and student alerts", icon: UsersRound },
  { to: "/scheduling", label: "Scheduling", description: "Check lesson times and examination sessions", icon: CalendarClock },
  {
    to: "/assessments",
    label: "My assessments",
    description: "Papers assigned to you and mark entry work",
    icon: ClipboardCheck,
  },
  {
    to: "/result-review",
    label: "Assigned results",
    description: "Review results for your assigned classes",
    icon: ClipboardList,
  },
  {
    to: "/attendance",
    label: "Attendance",
    description: "Class attendance registers and records",
    icon: CalendarCheck,
  },
  {
    to: "/communications",
    label: "Communications",
    description: "School announcements and messages",
    icon: Megaphone,
  },
];

const shortcutLinkClass =
  "group flex min-h-24 flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-colors hover:border-teal-600/40 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2";

export default function TeacherOverview() {
  // Same query key and request shape as the first page of the assessment
  // workspace (AssessmentWorkspace), so the TanStack cache is shared.
  const papersQuery = useQuery({
    queryKey: ["assigned-papers", 1],
    queryFn: () => assessmentsApi.assignedPapers({ page: 1, limit: 20 }),
  });
  const total = typeof papersQuery.data?.meta?.total === "number"
    ? papersQuery.data.meta.total
    : null;

  const metricBody = (
    <>
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-slate-600">Assigned papers</span>
        <span className="rounded-xl bg-teal-50 p-2 text-teal-700">
          <ClipboardCheck size={18} aria-hidden="true" />
        </span>
      </div>
      {papersQuery.isLoading ? (
        <span role="status" className="mt-4 block" aria-label="Loading assigned papers">
          <span className="block h-9 w-24 animate-pulse rounded-md bg-slate-200" aria-hidden="true" />
        </span>
      ) : papersQuery.isError ? (
        <span className="mt-4 block" role="alert">
          <span className="block text-sm text-red-700">
            {papersQuery.error?.message || "Unable to load assigned papers."}
          </span>
          <button
            type="button"
            className="mt-2 text-sm font-semibold text-navy-900 underline"
            onClick={() => papersQuery.refetch()}
          >
            Retry
          </button>
        </span>
      ) : (
        <span className="mt-4 block text-3xl font-semibold text-navy-900">
          {total === null ? "Not available" : total.toLocaleString()}
        </span>
      )}
    </>
  );

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title="Teacher workspace"
        description="Your classes, timetable, attendance, assessments and school messages."
      />

      <section aria-label="Assigned papers summary">
        {papersQuery.isError ? (
          <div className="max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" aria-label="Assigned papers">
            {metricBody}
          </div>
        ) : (
          <Link
            to="/assessments"
            className="block max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-colors hover:border-teal-600/40 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
            aria-label={total === null ? "Assigned papers" : `Assigned papers: ${total}`}
          >
            {metricBody}
          </Link>
        )}
      </section>

      <RegisterActivity />

      <section aria-label="Teaching shortcuts">
        <h2 className="mb-3 text-base font-semibold text-slate-900">Your work areas</h2>
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {shortcuts.map(({ to, label, description, icon: Icon }) => (
            <li key={to}>
              <Link to={to} className={shortcutLinkClass} aria-label={label}>
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700 transition-colors group-hover:bg-teal-100">
                  <Icon size={18} aria-hidden="true" />
                </span>
                <span className="text-sm font-semibold text-navy-950">{label}</span>
                <span className="text-sm text-slate-600">{description}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
